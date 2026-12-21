import { copy, detail, displayDate, providers, xml } from './feeds.mjs'

// A minimum support guarantee alone does not establish a retirement date.
export function modelPath(m) {
  if (!Object.hasOwn(providers,m.provider) || !m.key?.startsWith(m.provider+':') ||
      !/^https:\/\/[^/\s]+\//.test(m.source) || !(m.date || m.announced) ||
      !['scheduled','retired','earliest','deprecated','reroute','restricted'].includes(m.status)) return
  const slug=m.key.slice(m.provider.length+1)
  if (!slug || slug==='.' || slug==='..') return
  return '/models/'+m.provider+'/'+encodeURIComponent(slug)
}

const labels = {
  en:{
    fields:['Official source', 'Subscribe', 'Announced', 'Change history', 'Previous date', 'Shutdown date'],
    scheduled:'The provider has confirmed the shutdown date.',
    retired:'This model is no longer available on this API.',
    earliest:'The exact shutdown date is still open.',
    deprecated:'The provider has not set a retirement date.',
    reroute:'Requests switch to a different model automatically.',
    restricted:'New access is restricted.',
  },
  ko:{
    fields:['공식 문서 열기', '구독하기', '공지일', '변경 기록', '이전 일정', '종료일'],
    scheduled:'제공사가 모델 종료일을 확정했습니다.',
    retired:'이 API에서 모델 제공이 종료됐습니다.',
    earliest:'정확한 종료일은 아직 확정되지 않았습니다.',
    deprecated:'지원 중단이 예고됐고 종료일은 아직 미정입니다.',
    reroute:'요청이 다른 모델로 자동 전환됩니다.',
    restricted:'신규 이용이 제한됩니다.',
  },
  ja:{
    fields:['公式資料を開く', '購読する', '発表日', '変更履歴', '変更前の日付', '提供終了日'],
    scheduled:'提供終了日が確定しました。',
    retired:'このAPIでの提供は終了しました。',
    earliest:'正式な提供終了日は未確定です。',
    deprecated:'非推奨となりましたが、提供終了日は未定です。',
    reroute:'リクエストは自動的に別のモデルへ転送されます。',
    restricted:'新規利用が制限されます。',
  },
  zh:{
    fields:['查看官方文档', '订阅', '公告日期', '变更记录', '原定日期', '下线日期'],
    scheduled:'服务商已确认下线日期。',
    retired:'此模型已从该 API 下线。',
    earliest:'具体下线日期尚未确定。',
    deprecated:'此模型已弃用，下线日期尚未确定。',
    reroute:'请求会自动转到其他模型。',
    restricted:'新用户的访问受限。',
  },
  fr:{
    fields:['Source officielle', 'S’abonner', 'Date d’annonce', 'Historique des modifications', 'Date précédente', 'Date de retrait'],
    scheduled:'La date de retrait est confirmée.',
    retired:'Ce modèle a été retiré de cette API.',
    earliest:'La date exacte du retrait reste à confirmer.',
    deprecated:'Le modèle est obsolète. La date de retrait reste à confirmer.',
    reroute:'Les requêtes sont redirigées vers un autre modèle.',
    restricted:'Les nouveaux accès sont limités.',
  },
}

export function modelContent(m, events, code, origin) {
  const names=copy[code]
  const [official,subscribe,announced,history,previous,retirement]=labels[code].fields
  const region=Object.hasOwn(names.region,m.region)?names.region[m.region]:m.region
  const status=names.status[m.status]
  const summary=labels[code][m.status]
  const date=displayDate(m,time=>new Date(time).toISOString().slice(0,10),names)
  const subject=[m.id,m.region!=='global' && region,status,date].filter(Boolean).join(' · ')
  const replacement=m.replacement && names.replacement+' · '+m.replacement
  const description=[m.platform,subject,replacement,m.announced && announced+' '+m.announced].filter(Boolean).join(' · ')+'. '+summary
  const row=(key,value)=>value?`<div><dt>${xml(key)}</dt><dd>${xml(value)}</dd></div>`:''
  const facts=row(announced,m.announced)+row(['retired','scheduled'].includes(m.status)?retirement:status,date)+
    row(names.replacement,m.replacement)
  const changes=events.filter(e=>e.key===m.key && ['change','replacement','cancel'].includes(e.type))
    .sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)).map(e=>{
      const action=names.type[e.type] || names.status.cancelled
      const before=e.type!=='replacement' && e.previousDate && previous+' '+e.previousDate
      const after=e.type==='replacement'?e.replacement:e.type==='change'?e.date:''
      return row(e.publishedAt.slice(0,10),[action,[before,after].filter(Boolean).join(' → ')].filter(Boolean).join(' · '))
    }).join('')
  const part=m.key.split(':').map(encodeURIComponent).join('/')
  return {
    name:subject+' | Sunset', description, rss:'/rss/'+part+'.xml?lang='+code,
    fields:{
      id:xml(m.id),platform:xml(m.platform),region:xml(region),provider:providers[m.provider],official,subscribe,
      status:summary,facts,
      history:changes?`<h2>${history}</h2><dl>${changes}</dl>`:'',
      source:xml(m.source.replace(/\.md$/,'')),subscribeUrl:xml(detail(origin,m.key,code)+'&subscribe=1'),
      ics:'/calendar/'+part+'.ics?lang='+code
    }
  }
}
