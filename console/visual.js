const paths = {
  terminal:'M4 5l7 7-7 7m9 0h7',
  history:'M3 12a9 9 0 1 1 2.3 6M3 5v7h6m3-5v5l3 2',
  book:'M12 6q-4-3-10-1v14q5-2 10 1 5-3 10-1V5q-6-2-10 1v14',
  sun:'M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.7 1.7m12.6 12.6L20 20M4 20l1.7-1.7M18.3 5.7 20 4',
  moon:'M20.9 14A9 9 0 0 1 10 3.1 9 9 0 1 0 20.9 14Z',
  server:'M5 3h14q2 0 2 2v3q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM5 14h14q2 0 2 2v3q0 2-2 2H5q-2 0-2-2v-3q0-2 2-2ZM7 6.5h.1M7 17.5h.1',
  copy:'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2ZM15 5q0-2-2-2H5q-2 0-2 2v8q0 2 2 2',
  sliders:'M3 6h4m5 0h9M3 18h9m5 0h4M12 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  wrench:'M21 6a6 6 0 0 1-7.6 7.5L6.5 21a2.5 2.5 0 1 1-3.5-3.5l7.4-6.9A6 6 0 0 1 18 3l-4 4 3 3Z',
  refresh:'M20 10A8.2 8.2 0 0 0 5 7l-1 2m0-5v5h5M4 14a8.2 8.2 0 0 0 15 3l1-2m0 5v-5h-5',
  search:'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM16 16l5 5',
  undo:'M3 5v6h6M3 11a9 9 0 1 1 2.5 7',
  down:'m6 9 6 6 6-6', right:'m9 6 6 6-6 6',
  braces:'M9 3H8Q5 3 5 6v3q0 3-3 3 3 0 3 3v3q0 3 3 3h1m6-18h1q3 0 3 3v3q0 3 3 3-3 0-3 3v3q0 3-3 3h-1',
  expand:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  shrink:'M9 4v5H4m16 0h-5V4m0 16v-5h5m-16 0h5v5',
  format:'M3 5h18M7 10h10M7 15h8M3 20h14',wrap:'M3 5h16M3 11h14a4 4 0 0 1 0 8h-4m2.5-2.5L13 19l2.5 2.5M3 17h5',
  x:'M6 6l12 12M6 18 18 6',play:'M6 4Q6 2 8 3L21 11Q22 12 21 13L8 21Q6 22 6 20Z',
  receipt:'M5 2l3 2 4-2 4 2 3-2v20l-3-2-4 2-4-2-3 2ZM9 8h6m-6 4h6m-6 4h3',
  file:'M14 2H6q-2 0-2 2v16q0 2 2 2h12q2 0 2-2V8ZM14 2v6h6M8 12h8m-8 4h5',
  plus:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 8v8m-4-4h8',
  pencil:'M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1ZM15 5l4 4',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 14q0 1 2 1h8q2 0 2-1l1-14M10 10v7m4-7v7',
  users:'M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 20v-1q0-4 4-4h6q4 0 4 4v1M17 5q5 3 0 6m2 4q3 1 3 5',
  group:'M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM5 20q0-5 7-5t7 5M5 6q-4 2 0 5m14-5q4 2 0 5M1 18q0-3 3-3m16 0q3 0 3 3',
  user:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-1q0-5 8-5t8 5v1',
  wallet:'M19 8V4L5 6Q3 6 3 9v9q0 2 2 2h16V8H4m17 4h-5v4h5',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2',
  size:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5m-9 5v10',
  check:'m5 12 4 4L19 6',valid:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM8 12l3 3 5-6',
  alert:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 7v6m0 4h.01',
  flask:'M9 3h6m-5 0v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3M7 15h10',
  code:'M7 7l-5 5 5 5m10-10 5 5-5 5m-3-14-4 18',
  lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2Zm1 0V7a5 5 0 1 1 10 0v3m-5 5v2',
  activity:'M2 12h5l3-9 4 18 3-9h5'
}
export function icon(name) {
  return '<svg aria-hidden="true" class="ico i-'+name+'" viewBox="0 0 24 24" fill="'+(name==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>'
}
export function decorate() {
  document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i))
  // A static, decorative signal. No synthetic health measurements.
  const bands = []
  for(let j=0;j<38;j++){
    const t=j/37
    let d=''
    for (let x=0;x<=720;x+=3) {
      const s=x/720, a=Math.sin(s*Math.PI)
      const y=59 + a*(29*Math.sin(s*12+t*3.5-1.8) + 14*Math.sin(20*s-4*t+1.3)+17*(t-.5))
      d+=(x?'L':'M')+x+','+y.toFixed(1)
    }
    bands.push('<path d="'+d+'" fill="none" stroke="currentColor" stroke-opacity="'+(.15+.32*Math.pow(1-t,2))+'" stroke-width=".95"/>')
  }
  document.getElementById('wave').innerHTML=bands.join('')
}
