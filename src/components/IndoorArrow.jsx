import {useEffect,useState} from 'react'
import {ArrowUp,Signpost} from 'lucide-react'
import {direction} from '../lib/live'
import {useCompass} from '../lib/useCompass'

// Use the short side so rotating a phone doesn't end guidance.
const phoneQuery='(pointer: coarse) and (max-width: 600px), (pointer: coarse) and (max-height: 600px) and (max-width: 1000px)'
export function usePhone(){
  const [screen]=useState(()=>matchMedia(phoneQuery))
  const [phone,setPhone]=useState(screen.matches)
  useEffect(()=>{
    const update=()=>setPhone(screen.matches)
    screen.addEventListener('change',update)
    return ()=>screen.removeEventListener('change',update)
  },[screen])
  return phone
}

export const arrowText={
  en:{arrow:'Arrow',map:'Map',demo:'Demo',north:'North up · No compass',compass:'Phone compass',estimate:'Estimated from last checkpoint',ahead:'Ahead',left:'Turn left',right:'Turn right',back:'Turn around',up:'Go up',down:'Go down',signs:'Follow signs',level:'Level',remaining:'Simulated distance'},
  hi:{arrow:'तीर',map:'नक्शा',demo:'डेमो',north:'उत्तर ऊपर · कम्पास नहीं',compass:'फ़ोन कम्पास',estimate:'पिछले चेकपॉइंट से अनुमान',ahead:'सीधे आगे',left:'बाएँ मुड़ें',right:'दाएँ मुड़ें',back:'पीछे मुड़ें',up:'ऊपर जाएँ',down:'नीचे जाएँ',signs:'संकेत देखें',level:'तल',remaining:'डेमो दूरी'},
  bn:{arrow:'তীর',map:'মানচিত্র',demo:'ডেমো',north:'উত্তর উপরে · কম্পাস নেই',compass:'ফোন কম্পাস',estimate:'শেষ চেকপয়েন্ট থেকে আনুমানিক দূরত্ব',ahead:'সোজা এগোন',left:'বাঁয়ে ঘুরুন',right:'ডানে ঘুরুন',back:'পিছনে ঘুরুন',up:'উপরে যান',down:'নিচে যান',signs:'চিহ্ন অনুসরণ করুন',level:'তলা',remaining:'ডেমো দূরত্ব'}
}

export default function IndoorArrow({indoor,step,motion,sensor,language,progress=0}){
  const t=arrowText[language]
  const from=indoor.nodes[step],to=indoor.nodes[step+1],edge=indoor.edges[step]
  const vertical=to.level-from.level
  const bearing=vertical||edge.mode===5?null:direction(from,to)
  const heading=useCompass(sensor&&bearing!==null,undefined,true)
  const [fraction,setFraction]=useState(motion?.fraction??0)
  useEffect(()=>{
    if(!motion)return
    setFraction(motion.fraction)
    const timer=setInterval(()=>setFraction(motion.fraction),100)
    return ()=>clearInterval(timer)
  },[motion])
  const delta=((bearing-(heading??0)+540)%360)-180
  const angle=vertical?vertical>0?0:180:delta
  const [rotation,setRotation]=useState(angle)
  useEffect(()=>setRotation(last=>last+((angle-last)%360+540)%360-180),[angle])
  const cue=vertical?vertical>0?t.up:t.down:
    bearing===null?t.signs:heading===null?t.north:
    Math.abs(delta)<18?t.ahead:Math.abs(delta)>155?t.back:delta>0?t.right:t.left
  const distance=edge.distance*(motion?1-fraction:1-progress)
  const level=to.levelName||t.level+' '+to.level
  return <section className="indoor-finder" aria-label={t.arrow}>
    <div className="finder-dial" aria-hidden="true">
      {bearing===null&&!vertical?<Signpost/>:<ArrowUp strokeWidth={2.6} style={{transform:'rotate('+rotation+'deg)'}}/>}
    </div>
    <div className="finder-readout">
      <span>{motion?t.demo:heading!==null?t.compass:to.name}</span>
      <strong>{vertical||!edge.distance?level:(distance<1?'<1':Math.round(distance))+' m'}</strong>
      <b role="status">{cue}</b>
      {!vertical&&edge.distance>0&&<small>{motion?t.remaining:progress?({en:'Estimated remaining',hi:'अनुमानित शेष दूरी',bn:'আনুমানিক বাকি দূরত্ব'})[language]:t.estimate}</small>}
    </div>
  </section>
}
