'use strict'

// The trigger keeps keyboard focus. Arrow keys preview a choice, Escape cancels.
function picker(id, title, value, choices, compact=false) {
  const button=$(id)
  const item=choices.find(choice=>choice.value===value)
  button.value=value
  button.title=title+' · '+item.label
  button.setAttribute('role','combobox')
  button.setAttribute('aria-label',button.title)
  button.setAttribute('aria-haspopup','listbox')
  button.setAttribute('aria-expanded','false')
  button.classList.toggle('applied',!compact && value!=='all')
  const name=item.short??item.label
  button.innerHTML=(item.icon||'')+(name?`<span>${esc(name)}</span>`:'')+(compact?'':icon('down'))
  let menu, index, lifetime, typed='', lastKey=0

  function close(){
    if(!menu)return
    lifetime.abort()
    menu.remove()
    menu=null
    button.setAttribute('aria-expanded','false')
    button.removeAttribute('aria-activedescendant')
    button.removeAttribute('aria-controls')
    typed=''
  }
  function highlight(next,scroll=true){
    if(next<0||next>=choices.length)return
    menu.children[index]?.classList.remove('focused')
    index=next
    const row=menu.children[index]
    button.setAttribute('aria-activedescendant',row.id)
    row.classList.add('focused')
    if(!scroll)return
    // Scrolling the page would move the anchor or dismiss an upward-opening list.
    if(row.offsetTop<menu.scrollTop+5)menu.scrollTop=row.offsetTop-5
    const bottom=row.offsetTop+row.offsetHeight+5
    if(bottom>menu.scrollTop+menu.clientHeight)menu.scrollTop=bottom-menu.clientHeight
  }
  function choose(next){
    const key=choices[next].value
    close()
    if(key!==value){
      button.value=key
      button.dispatchEvent(new Event('change'))
    }
  }
  function open(){
    button.focus({preventScroll:true})
    menu=document.createElement('div')
    menu.className='pickerMenu'
    menu.id=id+'-options'
    menu.setAttribute('role','listbox')
    menu.setAttribute('aria-label',title)
    menu.innerHTML=choices.map((choice,i)=>`<div role="option" id="${id}-opt-${i}" data-index="${i}"
      aria-selected="${choice===item}" ${choice.description?`title="${esc(choice.description)}" aria-description="${esc(choice.description)}"`:''}
      ${choice.lang?`lang="${choice.lang}"`:''}>
      ${choice.optionIcon??choice.icon??''}<span>${esc(choice.label)}</span>${choice===item?icon('check'):''}</div>`).join('')
    const dialog=button.closest('dialog')
    ;(dialog||document.body).append(menu)
    button.setAttribute('aria-expanded','true')
    button.setAttribute('aria-controls',menu.id)
    const rect=button.getBoundingClientRect()
    const above=rect.top-16, below=window.innerHeight-rect.bottom-16
    const up=below<menu.scrollHeight+2&&above>below
    menu.style.maxHeight=(up?above:below)+'px'
    menu.style.minWidth=Math.max(compact?148:0,rect.width)+'px'
    const left=compact?rect.right-menu.offsetWidth:rect.left
    menu.style.left=Math.max(10,Math.min(left,window.innerWidth-menu.offsetWidth-10))+'px'
    menu.style.top=(up?rect.top-menu.offsetHeight-6:rect.bottom+6)+'px'
    highlight(choices.indexOf(item))
    menu.onmousedown=e=>e.preventDefault()
    menu.onpointermove=e=>{
      const row=e.target.closest('[role=option]')
      if(row&&e.pointerType==='mouse')highlight(Number(row.dataset.index),false)
    }
    menu.onclick=e=>{
      const row=e.target.closest('[role=option]')
      if(row)choose(Number(row.dataset.index))
    }
    lifetime=new AbortController()
    const options={signal:lifetime.signal,capture:true}
    document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!button.contains(e.target))close()},options)
    document.addEventListener('scroll',e=>{if(e.target!==menu)close()},options)
    window.addEventListener('resize',close,options)
    dialog?.addEventListener('close',close,options)
  }
  button.onclick=()=>menu?close():open()
  button.onblur=close
  button.onkeydown=e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return
    const key=e.key
    if(key==='Escape'&&menu){e.preventDefault();close();return}
    if(key==='Tab'){close();return}
    if(!['ArrowUp','ArrowDown','Home','End','Enter',' '].includes(key)&&key.length!==1)return
    e.preventDefault()
    if(!menu){
      open()
      if(['Enter',' ','ArrowDown','ArrowUp'].includes(key))return
    }
    if(key==='Enter'||key===' ')choose(index)
    else if(key==='Home')highlight(0)
    else if(key==='End')highlight(choices.length-1)
    else if(key==='ArrowUp'||key==='ArrowDown')highlight(index+(key==='ArrowUp'?-1:1))
    else{
      typed=(e.timeStamp-lastKey>700?'':typed)+key.toLowerCase()
      lastKey=e.timeStamp
      highlight(choices.findIndex(c=>[c.label,c.short].some(v=>v?.toLowerCase().startsWith(typed))))
    }
  }
}
