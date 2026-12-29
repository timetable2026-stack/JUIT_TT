"use client";
import { useEffect, useMemo, useState } from "react";
import { DAYS, type Dataset, type Slot } from "@/lib/types";
import { allRooms, allSections, selectSlots } from "@/lib/exportGrid";
import { Glyph } from "./Glyph";
import { SearchSelect } from "./SearchSelect";
import { DownloadButton, facultyName, TimetableGrid } from "./shared";

const kinds = ["section", "faculty", "room"] as const;
const names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const colors = ["#526bf2", "#16ad98", "#eaa039", "#9866ce"];
const formatDate = (date: string) => new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC"
});

export function Schedule({data,onCell}: {data: Dataset; onCell: (s: Slot) => void}) {
  const [kind,setKind] = useState<typeof kinds[number]>("section");
  const [ids,setIds] = useState({section:"",room:"",faculty:""});
  const [day,setDay] = useState(0);
  const [week,setWeek] = useState(false);
  useEffect(() => {
    const today = new Date().toLocaleDateString("en-US",{weekday:"long",timeZone:"Asia/Kolkata"});
    setDay(Math.max(0,names.indexOf(today)));
    try {
      const saved = JSON.parse(localStorage.getItem("tt_overview") || "null");
      if (saved && kinds.includes(saved.kind) && typeof saved.id === "string") {
        setKind(saved.kind);
        setIds(prev => ({...prev,[saved.kind]:saved.id}));
      }
    } catch {}
  },[]);
  const options = useMemo(() => {
    if (kind === "section") return allSections(data).map(s => ({label:s.id,value:s.id,group:s.group}));
    if (kind === "room") return allRooms(data).map(r => ({label:r,value:r}));
    return data.faculty.map(f => ({label:f.name,value:f.id,sub:f.id})).sort((a,b)=>a.label.localeCompare(b.label));
  },[kind,data]);
  const id = options.find(o => o.value === ids[kind])?.value ?? options[0]?.value ?? "";
  const slots = useMemo(() => selectSlots(data,{kind,id}),[kind,id,data]);
  const days = DAYS.map(d => slots.filter(s => s.day === d).sort((a,b)=>a.period-b.period));
  const current = days[day] ?? [];
  const sem = data.semesters.find(s => s.name === slots[0]?.semester);
  const counts = ["Lecture","Lab","Tutorial","Other"].map((label,i) => ({
    label, color:colors[i], n:slots.filter(s => i===3 ? !["Lecture","Lab","Tutorial"].includes(s.type) : s.type===label).length
  })).filter(c=>c.n);
  const peak = Math.max(1,...days.map(d=>d.length));
  return <>
    <header className="schedule-heading">
      <svg aria-hidden="true" className="ridges" viewBox="0 0 1200 230" preserveAspectRatio="none">
        {Array.from({length:32},(_,i)=><path key={i} d={`M-30 ${45+i*4} C150 ${-15+i*8} 230 ${240-i*3} 505 ${185+i*2} S810 ${90+i*5} 955 ${125+i*4} S1130 ${-5+i*8} 1240 ${50+i*3}`}/>)}
      </svg>
      {sem?.startDate && sem.endDate && <span><Glyph name="week" size={15}/>{formatDate(sem.startDate)} to {formatDate(sem.endDate)}</span>}
      <h2>Class <em>schedule</em></h2>
    </header>
    <div className="filter-panel">
      <div className="segments no-print" role="group" aria-label="Schedule type">
        {kinds.map((k,i) => <button key={k} aria-pressed={kind===k} onClick={()=>setKind(k)}>
          <Glyph name={i===0?"sections":i===1?"people":"rooms"} />{k}
        </button>)}
      </div>
      <SearchSelect key={kind} id="schedule-choice" ariaLabel={"Select "+kind} placeholder={"Find a "+kind} width="100%" value={id}
        options={options} onChange={value=>{
          setIds(prev=>({...prev,[kind]:value}));
          try { localStorage.setItem("tt_overview",JSON.stringify({kind,id:value})); } catch {}
        }}/>
      <div className="segments no-print" role="group" aria-label="Layout">
        <button aria-pressed={!week} onClick={()=>setWeek(false)}>Day</button>
        <button aria-pressed={week} onClick={()=>setWeek(true)}>Week</button>
      </div>
    </div>
    <div className="output-head no-print">
      <h3><span>{kind}</span> {options.find(o=>o.value===id)?.label ?? id}</h3>
      <div className="row no-print">{id && <DownloadButton kind={kind} id={id} label="Download" />}
        <button className="btn" onClick={()=>window.print()}>Print</button></div>
    </div>
    <div className="print-title">{kind} · {id}</div>
    <div className={week?"show-week":"print-week"}><TimetableGrid activeDay={DAYS[day]} onDay={d=>setDay(DAYS.findIndex(x=>x===d))} slots={slots} periods={data.periods} mode={kind==="section"?"class":kind} onCell={onCell}/></div>
    {!week && <div className="agenda-layout no-print">
      <section className="agenda">
        <div className="day-strip" role="group" aria-label="Weekdays">
          {days.map((list,i)=><button key={i} aria-pressed={day===i} onClick={()=>setDay(i)}>{DAYS[i]}<small>{list.length}</small></button>)}
        </div>
        <div key={kind+id+day} className="events">
          <h3>{names[day]} <small>{current.length} {current.length===1?"period":"periods"}</small></h3>
          {!current.length && <div className="empty">No classes scheduled on {names[day]}.</div>}
          {current.map((s,i)=><button key={s.key} className={"event "+s.type} onClick={()=>onCell(s)} style={{animationDelay:Math.min(i,6)*45+"ms"}}>
            <span className="event-time">{s.start}<small>{s.end}</small></span>
            <span className="event-body">
              <strong>{s.subjectName || s.subjectCode}</strong>
              <small>{[s.subjectCode,kind==="faculty"?s.batch:s.facultyIds.map(f=>facultyName(data,f)).join(", ")].filter(Boolean).join(" · ")}</small>
              </span><span className="event-tags"><b>{s.type}</b>{s.semester}<Glyph name="rooms" size={15}/>{s.room}</span>
            <Glyph name="arrow" />
          </button>)}
        </div>
      </section>
      <aside className="week-summary">
        <h3>Week at a glance</h3>
        <div className="period-total"><strong>{slots.length}</strong> periods</div>
        <div className="load-chart" key={kind+id} aria-label="Periods by day">
          {days.map((list,i)=><button key={i} aria-pressed={day===i} onClick={()=>setDay(i)}
            aria-label={names[i]+", "+list.length+" periods"}>
            <b>{list.length}</b>
            <i style={{height:Math.max(3,list.length/peak*85)+"px",animationDelay:i*50+"ms"}}/>
            {DAYS[i]}
          </button>)}
        </div>
        {counts.map(c=><div key={c.label} className="legend-row"><i style={{background:c.color}} />{c.label}<b>{c.n}</b></div>)}
        <button className="btn" onClick={()=>setWeek(true)}>View full week <Glyph name="arrow"/></button>
      </aside>
    </div>}
  </>;
}
