"""Import any GTFS archive with pathways into MOVO's versioned venue graph."""
import argparse, csv, io, json, math, zipfile
from pathlib import Path

def number(value, default=None):
    try:
        n = float(value)
        return n if math.isfinite(n) else default
    except (ValueError, TypeError):
        return default

def convert(archive, selected=None):
    with zipfile.ZipFile(archive) as z:
        def read(name):
            return list(csv.DictReader(io.StringIO(z.read(name).decode('utf-8-sig')))) if name in z.namelist() else []
        stops, paths = read('stops.txt'), read('pathways.txt')
        levels = {l['level_id']: l for l in read('levels.txt')}
        feed = (read('feed_info.txt') or [{}])[0]
    lookup = {s['stop_id']: s for s in stops}
    venues = []
    parents = selected or sorted({lookup[p['from_stop_id']].get('parent_station') for p in paths if p['from_stop_id'] in lookup} - {None, ''},key=lambda k:lookup[k]['stop_name'].casefold())
    for parent in parents:
        station = lookup.get(parent)
        if not station:
            continue
        station_stops = [s for s in stops if s.get('parent_station') == parent]
        ids = {s['stop_id'] for s in station_stops}
        edges, nodes, transfers = [], [], []
        for p in paths:
            if p['from_stop_id'] not in ids:
                continue
            edges.append(dict(id=p['pathway_id'], source=p['from_stop_id'], target=p['to_stop_id'], mode=int(p['pathway_mode']), bidirectional=p['is_bidirectional']=='1', length=number(p.get('length')), wheelchairLength=number(p.get('wheelchair_length')), seconds=number(p.get('traversal_time')), wheelchairSeconds=number(p.get('wheelchair_traversal_time')), slope=number(p.get('max_slope')), width=number(p.get('min_width')), stairs=number(p.get('stair_count')), facilityId=p.get('facility_id') or None, sign=p.get('signposted_as') or '', instructions=p.get('instructions') or '', name=p.get('pathway_name') or '', tactile=None, status='unknown'))
            if p['to_stop_id'] not in ids:
                link=edges.pop()
                other=lookup.get(link['target'],{}).get('parent_station')
                if other in parents:
                    transfers.append(dict(**link,stationId=other))
        connected = {e[k] for e in edges for k in ['source','target']}
        for s in station_stops:
            if s['stop_id'] not in connected:
                continue
            level = levels.get(s.get('level_id'), {})
            name = s.get('stop_desc') or s['stop_name']
            if s['location_type'] == '0':
                name = s.get('platform_name') or (('Platform ' + s['platform_code']) if s.get('platform_code') else s['stop_name'] + ' · ' + s['stop_id'])
            nodes.append(dict(id=s['stop_id'], name=name, lat=number(s.get('stop_lat'),number(station.get('stop_lat'),0)), lon=number(s.get('stop_lon'),number(station.get('stop_lon'),0)), level=number(level.get('level_index'),0), levelName=level.get('level_name','Ground level'), kind={'0':'platform','2':'entrance','4':'platform'}.get(s['location_type'],'waypoint'), wheelchair={'1':True,'2':False}.get(s.get('wheelchair_boarding')), checkpoint=s['stop_id']))
        if not nodes or not edges:
            continue
        venues.append(dict(schemaVersion=1,id=parent,name=station['stop_name'],city=station.get('municipality') or 'Boston area',lat=number(station.get('stop_lat'),0),lon=number(station.get('stop_lon'),0),source=dict(name=feed.get('feed_publisher_name','GTFS'),version=feed.get('feed_version',''),validUntil=feed.get('feed_end_date',''),type='GTFS pathways',geometry='Geographic pathway schematic, not a surveyed floor plan'),nodes=nodes,edges=edges,dropoffs=[dict(id='drop-'+n['id'],nodeId=n['id'],name=n['name'],lat=n['lat'],lon=n['lon'],designated=False,accessible=n['wheelchair'],roadDelaySeconds=0) for n in nodes if n['kind']=='entrance']))
        if transfers:
            venues[-1]['transfers']=transfers
    return venues

def outdoor_stops(archive,venues):
    mapped={v['id'] for v in venues}
    with zipfile.ZipFile(archive) as z:
        stops=csv.DictReader(io.StringIO(z.read('stops.txt').decode('utf-8-sig')))
        result=[]
        for s in stops:
            if s['stop_id'] in mapped or s['location_type'] not in ('1','0',''):
                continue
            lat,lon=number(s['stop_lat']),number(s['stop_lon'])
            if lat is None or lon is None:
                continue
            result.append(dict(stopId=s['stop_id'],station=s['location_type']=='1',
                name=s['stop_name'],lat=lat,lon=lon,wheelchair={'1':True,'2':False}.get(s.get('wheelchair_boarding'))))
    return result

if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('archive')
    parser.add_argument('--stations',nargs='+',help='Restrict import to specific station IDs')
    parser.add_argument('--all',action='store_true',help='Import every station with indoor pathways')
    parser.add_argument('--out',default='public/data/venues.json')
    args=parser.parse_args()
    venues=convert(args.archive,None if args.all else args.stations)
    target=Path(args.out); target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text(json.dumps(venues,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    if not args.stations or args.all:
        stops=outdoor_stops(args.archive,venues)
        target.with_name('mbta-stops.json').write_text(json.dumps(stops,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
        print(f'Indexed {len(stops)} outdoor stations and stops')
    print(f'Imported {len(venues)} venues, {sum(len(v["nodes"]) for v in venues)} nodes, {sum(len(v["edges"]) for v in venues)} directed pathways to {target}')
