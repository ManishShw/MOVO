"""Import any GTFS archive with pathways into MOVO's versioned venue graph."""
import argparse, csv, io, json, math, zipfile
from pathlib import Path

def number(value, default=None):
    try:
        n = float(value)
        return n if math.isfinite(n) else default
    except (ValueError, TypeError):
        return default

def read_gtfs(archive, name):
    with zipfile.ZipFile(archive) as z:
        if name not in z.namelist():
            return []
        return list(csv.DictReader(io.StringIO(z.read(name).decode('utf-8-sig'))))

def distance(a, b):
    r=math.pi/180
    dy=(b['lat']-a['lat'])*r
    dx=(b['lon']-a['lon'])*r
    q=math.sin(dy/2)**2+math.cos(a['lat']*r)*math.cos(b['lat']*r)*math.sin(dx/2)**2
    return 6371000*2*math.asin(min(1,math.sqrt(q)))

def convert(archive, selected=None):
    with zipfile.ZipFile(archive) as z:
        def read(name):
            return list(csv.DictReader(io.StringIO(z.read(name).decode('utf-8-sig')))) if name in z.namelist() else []
        stops, paths = read('stops.txt'), read('pathways.txt')
        levels = {l['level_id']: l for l in read('levels.txt')}
        feed = (read('feed_info.txt') or [{}])[0]
    lookup = {s.get('stop_id',''): s for s in stops if s.get('stop_id')}
    parent_ids={s['stop_id'] for s in stops if s.get('location_type')=='1'}
    venues = []
    discovered={s.get('parent_station') for s in stops if s.get('parent_station')} | (parent_ids & {e.get('source') for e in paths})
    parents = selected if selected is not None else sorted((discovered & parent_ids) or discovered,key=lambda k:lookup.get(k,{}).get('stop_name',k).casefold())
    for parent in parents:
        station = lookup.get(parent)
        if not station:
            continue
        station_stops = [s for s in stops if s.get('parent_station') == parent]
        station_stops += [station] if station not in station_stops else []
        ids = {s['stop_id'] for s in station_stops}
        edges, nodes, transfers = [], [], []
        for p in paths:
            if p.get('from_stop_id') not in ids or p.get('to_stop_id') not in lookup:
                continue
            try: mode=int(p.get('pathway_mode','1'))
            except (TypeError,ValueError): mode=1
            edges.append(dict(id=p.get('pathway_id') or f'{p["from_stop_id"]}-{p["to_stop_id"]}', source=p['from_stop_id'], target=p['to_stop_id'], mode=mode, bidirectional=p.get('is_bidirectional','1')=='1', length=number(p.get('length')), wheelchairLength=number(p.get('wheelchair_length')), seconds=number(p.get('traversal_time')), wheelchairSeconds=number(p.get('wheelchair_traversal_time')), slope=number(p.get('max_slope')), width=number(p.get('min_width')), stairs=number(p.get('stair_count')), facilityId=p.get('facility_id') or None, sign=p.get('signposted_as') or '', instructions=p.get('instructions') or '', name=p.get('pathway_name') or '', tactile=None, status='unknown'))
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
            name = s.get('platform_name') or s.get('stop_desc') or s.get('stop_name') or s['stop_id']
            if s['location_type'] == '0':
                name = s.get('platform_name') or (('Platform ' + s['platform_code']) if s.get('platform_code') else s.get('stop_name',s['stop_id']) + ' · ' + s['stop_id'])
            lat=number(s.get('stop_lat'),number(station.get('stop_lat'),0));lon=number(s.get('stop_lon'),number(station.get('stop_lon'),0))
            nodes.append(dict(id=s['stop_id'], name=name, lat=lat, lon=lon, level=number(level.get('level_index'),number(s.get('level_index'),0)), levelName=level.get('level_name') or s.get('level_name') or 'Ground level', kind={'0':'platform','2':'entrance','4':'platform'}.get(s.get('location_type'),'waypoint'), wheelchair={'1':True,'2':False}.get(s.get('wheelchair_boarding')), checkpoint=s['stop_id']))
        if not nodes or not edges:
            continue
        node_by_id={n['id']:n for n in nodes}
        for edge in edges:
            if edge['length'] is None:
                edge['length']=distance(node_by_id[edge['source']],node_by_id[edge['target']])
            if edge['mode']==5 and edge['seconds'] is None:
                edge['seconds']=45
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
            if s['stop_id'] in mapped or s.get('location_type','') not in ('1','0',''):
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
        index_name='mbta-stops.json' if 'mbta' in target.stem.lower() else target.stem+'-stops.json'
        target.with_name(index_name).write_text(json.dumps(stops,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
        print(f'Indexed {len(stops)} outdoor stations and stops')
    print(f'Imported {len(venues)} venues, {sum(len(v["nodes"]) for v in venues)} nodes, {sum(len(v["edges"]) for v in venues)} directed pathways to {target}')
