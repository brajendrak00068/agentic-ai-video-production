// The preview card of the ChatGPT surface (chatgpt.ts). ChatGPT shows the user
// no image a tool returns as an MCP image block; what it shows is a UI resource
// linked to the tool (MCP Apps, `_meta.ui.resourceUri`). render_preview's frames
// travel to that card in the result's `_meta`, which the model never reads.

export const FRAME_CARD_URI = 'ui://levea/preview-frames-v1.html';
export const FRAME_CARD_MIME = 'text/html;profile=mcp-app';
export const FRAME_CARD_TOOL = 'render_preview';
const FRAMES_KEY = 'levea/frames';

/** What links the tool to the card. */
export const FRAME_CARD_TOOL_META = {
  ui: { resourceUri: FRAME_CARD_URI },
  'openai/outputTemplate': FRAME_CARD_URI,
  'openai/toolInvocation/invoking': 'Rendering frames',
  'openai/toolInvocation/invoked': 'Frames rendered',
} as const;

const HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{color-scheme:light dark}
body{margin:0;padding:12px;font:13px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif}
#frames{display:flex;gap:12px;overflow-x:auto}
figure{margin:0;flex:0 0 auto;max-width:100%}
img{display:block;max-width:100%;max-height:420px;border-radius:8px}
figcaption{padding-top:6px;opacity:.7}
</style></head><body><div id="frames" role="list" aria-label="Preview frames"></div>
<script>
(function(){
  var root=document.getElementById('frames'),shown='';
  function find(v,depth){
    if(!v||typeof v!=='object'||depth>5)return null;
    if(Array.isArray(v['${FRAMES_KEY}']))return v['${FRAMES_KEY}'];
    for(var k in v){var hit=find(v[k],depth+1);if(hit)return hit;}
    return null;
  }
  function size(){
    var h=Math.ceil(document.body.getBoundingClientRect().height);
    send({method:'ui/notifications/size-changed',params:{height:h}});
    if(window.openai&&window.openai.notifyIntrinsicHeight)window.openai.notifyIntrinsicHeight(h);
  }
  function show(source){
    var frames=find(source,0);
    if(!frames||!frames.length)return;
    var key=frames.map(function(f){return f.time+':'+f.data.length;}).join();
    if(key===shown)return;
    shown=key;root.textContent='';
    frames.forEach(function(f){
      var fig=document.createElement('figure'),img=document.createElement('img');
      fig.setAttribute('role','listitem');
      img.onload=size;
      img.alt=f.time===null?'Preview frame':'Preview frame at '+f.time+' seconds';
      img.src='data:'+f.mimeType+';base64,'+f.data;
      fig.appendChild(img);
      if(f.time!==null){var cap=document.createElement('figcaption');cap.textContent=f.time+' s';fig.appendChild(cap);}
      root.appendChild(fig);
    });
  }
  function send(m){m.jsonrpc='2.0';window.parent.postMessage(m,'*');}
  window.addEventListener('message',function(e){
    if(e.source!==window.parent||!e.data||e.data.jsonrpc!=='2.0')return;
    if(e.data.id===1&&e.data.result)send({method:'ui/notifications/initialized'});
    if(e.data.method==='ui/notifications/tool-result')show(e.data.params);
  });
  function fromHost(){if(window.openai)show(window.openai.toolResponseMetadata);}
  window.addEventListener('openai:set_globals',fromHost);
  send({id:1,method:'ui/initialize',params:{protocolVersion:'2026-01-26',appInfo:{name:'levea-preview-frames',version:'1'},appCapabilities:{}}});
  fromHost();
})();
</script></body></html>`;

export const FRAME_CARD_RESOURCE = { uri: FRAME_CARD_URI, name: 'Preview frames', mimeType: FRAME_CARD_MIME } as const;

/** The card's contents. It loads nothing from the network: the frames arrive with the tool result. */
export function frameCardContents() {
  return {
    ...FRAME_CARD_RESOURCE,
    text: HTML,
    _meta: {
      ui: { prefersBorder: true, domain: 'https://livecore.ai', csp: { connectDomains: [], resourceDomains: [] } },
      'openai/widgetDescription': 'Shows the user the rendered frames, each with its time.',
    },
  };
}

type Block = { type: string; text?: string; data?: string; mimeType?: string };
type Reply = { content: Block[]; structuredContent?: Record<string, unknown>; _meta?: Record<string, unknown> };

/** render_preview's reply with its frames for the card, and one line telling the model the user sees them. */
export function withFrameCard<T>(reply: T): T {
  const r = reply as unknown as Reply;
  const images = r.content.filter((b) => b.type === 'image' && b.data);
  if (images.length === 0) return reply;
  const listed = Array.isArray(r.structuredContent?.frames) ? r.structuredContent.frames as Array<{ timestamp?: unknown }> : [];
  const frames = images.map((b, i) => {
    const time = listed.length === images.length ? listed[i]?.timestamp : undefined;
    return { data: b.data!, mimeType: b.mimeType ?? 'image/jpeg', time: typeof time === 'number' ? time : null };
  });
  const note = { type: 'text', text: 'The user sees these frames in a card above your reply.' };
  return { ...r, content: [...r.content, note], _meta: { ...r._meta, [FRAMES_KEY]: frames } } as unknown as T;
}
