"use strict";
const tape = JSON.parse(document.getElementById('record').textContent);
const $ = id => document.getElementById(id);
const canvas = document.querySelector('canvas'), ctx = canvas.getContext('2d');
const colors=['#72e6d3','#ff9676','#ebd267','#bf9dfa','#8fb7ff','#f7a6cf','#b6ed74','#dededb'];
const labels=['P1','P2','P3','P4','P5','P6','P7','P8'];
const {tracks,actions,duration}=tape;
const clock=t=>(t/20).toFixed(2)+'s';
$('slider').max=duration;
$('meta').textContent=(tape.synthetic?'SIMULATION':'REPLAY')+'  /  20 HZ';
let tick=0, turn=0, playing=false, lastShown=-2, originTick=0, start=0;
const report=JSON.parse($('report').textContent);
if(report){
    const r=report;
    document.body.classList.add('review');
    $('review').hidden=false;
    $('meta').textContent=(tape.synthetic?'SIMULATED REVIEW':'STAFF REVIEW')+'  /  '+r.reason.toUpperCase();
    function jump(id,text,t){
        $(id).textContent=text;
        $(id).disabled=t==null;
        $(id).onclick=()=>seek(t);
    }
    jump('flag','Flag  ·  T '+r.flagTick,r.flagTick);
    jump('peak',r.peakSwings+' swings / 20 ticks',r.swingTick);
    jump('step',r.stepTick==null?'No eligible step':'Longest step  ·  '+(r.maxStepMm/1000).toFixed(3)+' blocks',r.stepTick);
    $('metrics').textContent=r.pingMs+' ms ping at flag   ·   Excluded steps '+r.excludedSteps+'   ·   Slow intervals '+r.slowTicks.length;
    $('loss').textContent=[r.lostEvents?'Events dropped':'',r.ending==='complete'?'':'Ended early · '+r.ending.replace('_',' ')].filter(Boolean).join(' / ');
    $('context').textContent='Case '+r.id+'   /   '+new Date(r.flaggedUtcMs).toISOString()+'   /   '+r.sampleCount+' samples in '+(r.elapsedMs/1000).toFixed(2)+'s';
    document.querySelector('.hint').textContent='Manual review only   ·   Position sampled every 4 ticks before the flag, then every tick. Playback interpolates gaps at 20 Hz. Contact markers show event positions, not reach.';
    tick=r.flagTick;
}
const participants=tracks.map((_,i)=>{
    $('follow').add(new Option('Follow '+labels[i],i));
    const row=document.createElement('div');
    row.className='person';
    row.innerHTML='<div><i></i><strong></strong><b></b></div><div class="bar"><span></span></div><small class="quiet"></small>';
    row.querySelector('strong').textContent=labels[i];
    row.querySelector('i').style.background=colors[i];
    $('roster').append(row);
    return row;
});
function describe(a){
    const label=a.kind.replaceAll('_',' ');
    const target=a.target==null?'':' → '+labels[a.target];
    const value=['hit','heal','strike','damage'].includes(a.kind)?'  '+a.amount/100+' HP': a.amount?' ×'+a.amount:'';
    const detail=a.detail?'  ·  '+a.detail.replaceAll('_',' '):'';
    return labels[a.actor]+'  '+label+target+value+detail;
}
const rows=actions.map(a=>{
    const row=document.createElement('button'), time=document.createElement('small'), text=document.createElement('span');
    time.textContent=clock(a.t);
    time.style.color=colors[a.actor];
    text.textContent=describe(a);
    row.append(time,text);
    row.onclick=()=>seek(a.t);
    $('feed').append(row);
    return row;
});
if(!rows.length) $('feed').textContent='No interactions recorded.';
const {sin,cos,PI}=Math;
function poly(points,fill,edge){
    ctx.beginPath();for(const point of points)ctx.lineTo(...point);
    ctx.closePath();ctx.fillStyle=fill;ctx.fill();
    if(edge){ctx.strokeStyle=edge;ctx.lineWidth=0.7;ctx.stroke()}
}
function line(a,b,ink,width=1){
    ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);
    ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.stroke();
}
function txt(text,x,y,ink,size=12){
    ctx.fillStyle=ink;ctx.textAlign='center';ctx.font='bold '+size+'px system-ui';ctx.fillText(text,x,y);
}
function ellipse(x,y,rx,ry,ink){
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=ink;ctx.fill()
}
const pos=p=>p.pos.map(v=>v/1000);
const bounds=(ps,axis)=>[Math.min(...ps.map(p=>p[axis])),Math.max(...ps.map(p=>p[axis]))];
function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio,2);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
        canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    const poses=tracks.map(track=>track[tick]), ps=poses.map(pos);
    const focus=+$('follow').value, angle=.66+PI/2*turn, C=cos(angle),S=sin(angle);
    const rotate=([x,y,z])=>[x*C-z*S,(x*S+z*C)*.48-y*.877];
    const flat=ps.map(rotate),[xl,xr]=bounds(flat,0),[yu,yd]=bounds(flat,1);
    const [cx,cy]=flat[focus]||[(xl+xr)/2,(yu+yd)/2];
    const scale=focus>=0?Math.min((h-60)/6,w/6):Math.min(w/(xr-xl+4.2),(h-60)/(yd-yu+5.5),96);
    const point=(x,y,z)=>{
        const [u,v]=rotate([x,y,z]);
        return [w/2+(u-cx)*scale,h*.55+20+(v-cy+.67)*scale];
    };
    // Reference floor is relative to the lowest participant. Grid spacing grows for long jumps.
    const base=focus>=0?ps[focus][1]:Math.min(...ps.map(p=>p[1]));
    const spacing=2**Math.max(0,Math.ceil(Math.log2(28/scale)));
    const n=Math.ceil(Math.max(w,h)/(spacing*scale)*1.7);
    const ox=Math.floor((C*cx+S*(cy+.877*base)/.48)/spacing);
    const oz=Math.floor((-S*cx+C*(cy+.877*base)/.48)/spacing);
    const grid=(x,z)=>point(x*spacing,base,z*spacing);
    for(let i=-n;i<=n;i++){
        const x=ox+i,z=oz+i;
        line(grid(x,oz-n),grid(x,oz+n),x%4?'#304546':'#3d5656',.75);
        line(grid(ox-n,z),grid(ox+n,z),z%4?'#304546':'#3d5656',.75);
    }
    for(let x=ox-n;x<=ox+n;x++)if(x%4===0)
        for(let z=oz-n;z<=oz+n;z++)if(z%4===0)ellipse(...grid(x,z),2,2,'#557070');
    let cursor=0;
    while(cursor<actions.length && actions[cursor].t<=tick)cursor++;
    let first=cursor;
    while(first && actions[first-1].t>=tick-16)first--;
    const recent=actions.slice(first,cursor);
    const placed=new Map();
    for(let j=0;j<cursor;j++){
        const a=actions[j];
        if(a.kind==='place')placed.set(a.at.join(),a);
        if(a.kind==='break')placed.delete(a.at.join());
    }
    function cube(x,y,z,dx,dy,dz,top,front,side,project=point,rotation=0){
        const X=x+dx,Z=z+dz;
        const a=project(x,y+dy,z),b=project(X,y+dy,z),c=project(X,y+dy,Z),d=project(x,y+dy,Z);
        const u=project(x,y,z),v=project(X,y,z),r=project(X,y,Z),s=project(x,y,Z);
        poly(sin(angle+rotation)>0?[b,c,r,v]:[a,d,s,u],side);
        poly(cos(angle+rotation)>0?[c,d,s,r]:[b,a,u,v],front);
        poly([a,b,c,d],top);
    }
    for(const a of placed.values()){
        const [x,y,z]=a.at.map(v=>v/1000);
        cube(x,y,z,1,1,1,'#718278','#465e58','#34504c');
    }
    ps.forEach(([x,y,z],i)=>{
        const trail=tracks[i];
        for(let j=tick;j>Math.max(0,tick-22);j--){
            if(trail[j].cut)break;
            ctx.globalAlpha=(22-tick+j)/28;
            line(point(...pos(trail[j-1])),point(...pos(trail[j])),colors[i],2.8);
        }
        ctx.globalAlpha=1;
        ellipse(...point(x,base,z),.53*scale,.27*scale,'#0b1417aa');
        if(y!==base)line(point(x,base,z),point(x,y,z),'#729690',1);
    });
    const tags=[];
    for(const i of ps.map((_,i)=>i).sort((a,b)=>flat[a][1]-flat[b][1])){
        const [x,y,z]=ps[i],p=poses[i],ink=colors[i],a=p.yaw*PI/1800;
        const [u,v]=point(x,y,z);
        const hurt=recent.some(e=>((e.kind==='hit'&&e.target===i)||(e.kind==='damage'&&e.actor===i))&&tick-e.t<4);
        const swinging=recent.some(e=>e.actor===i&&['hit','swing','strike','interact'].includes(e.kind)&&tick-e.t<5);
        const low=!!(p.flags&1);
        const moving=tick && !p.cut && tracks[i][tick-1].pos.some((q,k)=>q!==p.pos[k]);
        const stride=moving?sin(tick*((p.flags & 2) ? .98 : .61))*.14:0;
        const front=hurt?'#fc8077':ink;
        const head=low?1.08:1.38;
        const local=(dx,dy,dz)=>point(x+dx*cos(a)-dz*sin(a),y+dy,z+dx*sin(a)+dz*cos(a));
        const part=(...args)=>cube(...args,local,a);
        const near=sin(angle+a)>0?1:-1;
        function arm(s){
            const swing=s===1 && swinging;
            const ax=s<0?-.525:.315, base=head-(swing?.31:.62);
            part(ax,base,-.13,.21,swing?.31:.61,swing?.59:.26,front,ink,'#47737b');
            part(ax,base-.04,swing?.4:-.14,.21,.16,swing?.14:.28,'#526a72','#324349','#1c2d33');
        }
        if(p.hp>0){
            for(const s of [-near,near]){
                const l=s<0?-.245:.015,f=-.13+stride*s;
                part(l,0,f,.23,low?.43:.68,.26,'#34494a','#415563','#253b44');
                part(l,0,f-.02,.24,.16,.34,'#364e58','#213640','#101e27');
            }
            arm(-near);
            part(-.31,head-.73,-.185,.62,.74,.37,front,front,ink+'ad');
            part(-.32,head-.69,-.2,.64,.11,.4,'#283f47','#1c3034','#132026');
            arm(near);
            part(-.3,head,-.3,.6,.23,.6,'#c8d8cf','#b9c9be','#80978c');
            part(-.3,head+.18,-.3,.60,.17,.60,'#364346','#24383c','#19282b');
            if(cos(angle+a)>0)line(local(-.21,head+.26,.31),local(.21,head+.26,.31),ink,2);
            part(-.308,head+.35,-.31,.616,.24,.62,hurt?'#ffcbb9':'#f2eddb','#d9dfd8','#92ada4');
            const dir=point(x-.92*sin(a),y+.01,z+.92*cos(a));
            line([u,v],dir,ink,2);ellipse(...dir,3,3,ink);
            if(p.item!=='air'){
                const hand=local(.42,head-(swinging?.26:.53),swinging?.5:.16);
                const tip=local(.42,head+(swinging?-.21:.24)-p.pitch/2000,swinging?1.5:.61);
                if(p.item.includes('sword')){
                    line(hand,tip,'#12262a',7);line(hand,tip,'#f2f8f2',4);
                    line(local(.26,head-(swinging?.26:.45),swinging?.58:.2),
                         local(.58,head-(swinging?.26:.45),swinging?.58:.2),'#f7cf71',4);
                }else ellipse(...hand,scale*.09,scale*.12,ink);
            }
        }else{
            cube(x-.7,y,z-.23,1.4,.22,.46,'#56625f','#313d3f','#0f1f23');
        }
        const [,ty]=point(x,y+(p.hp?head+.78:.65),z);
        if(u>0 && u<w && v>0 && v<h+scale)tags.push({u,ty,i,p,ink});
    }
    for(const {u,ty,i,p,ink} of tags){
        const labelX=Math.max(39,Math.min(w-39,u));
        let labelY=Math.max(labelX>w-280?78:26,ty-14);
        for(const other of tags){
            if(Math.abs(other.x-labelX)<75 && Math.abs(other.y-labelY)<26)labelY=other.y+27;
        }
        const here=tags.find(tag=>tag.i===i);
        here.x=labelX;here.y=labelY;
        ctx.fillStyle='#0c191bea';ctx.fillRect(labelX-37,labelY-15,74,25);
        txt(labels[i]+'   '+(p.hp/100),labelX,labelY,ink);
        ctx.fillStyle=ink;ctx.fillRect(labelX-37,labelY+7,74*p.hp/p.max,3);
    }
    for(const e of recent){
        const k=(tick-e.t)/17,[x,y,z]=ps[e.actor],q=ps[e.target]||ps[e.actor];
        const from=point(x,y+1,z),to=point(q[0],q[1]+1,q[2]);
        const color=e.kind==='hit'?'#ffac7a':e.kind==='heal'?'#a5fa90':colors[e.actor];
        ctx.globalAlpha=Math.min(1,1.5-k*1.5);
        if(e.kind==='strike'||e.kind==='damage'){
            const [px,py]=point(...e.at.map(v=>v/1000));
            const ink=e.kind==='strike'?'#ffc481':'#ff887e';
            ellipse(px,py,17,8,ink);ellipse(px,py,14,6,'#172624');
            line([px,py],[px,py-44],ink,1.5);
            txt(e.kind==='strike'?'TARGET':'SOURCE',px,py-52,ink,11);
        }
        if(e.target!=null){
            ctx.setLineDash(e.kind==='hit'?[]:[5,4]);line(from,to,color,2.5);ctx.setLineDash([]);
            ellipse(from[0]+(to[0]-from[0])*k,from[1]+(to[1]-from[1])*k,4,4,'#ffffff');
        }
        if(['hit','heal','hand_off','ability','map_claim'].includes(e.kind)){
            const label=e.kind==='hit'?'−'+(e.amount/100):e.kind==='heal'?'+'+(e.amount/100):e.kind.replace('_',' ').toUpperCase();
            txt(label,to[0]+39,to[1]-k*47,color,17);
        }
        ctx.globalAlpha=1;
    }
    const bar=spacing*scale;
    line([24,h-27],[24+bar,h-27],'#b5cac8',2);
    txt(spacing+' block'+(spacing===1?'':'s'),24+bar/2,h-36,'#b5cac8',11);
    poses.forEach((p,i)=>{
        const row=participants[i];
        row.querySelector('b').textContent=p.hp/100+' / '+p.max/100+' HP';
        const span=row.querySelector('span');
        span.style.width=p.hp/p.max*100+'%';span.style.background=colors[i];
        row.querySelector('small').textContent=p.item.replaceAll('_',' ')+(p.flags&4?' · blocking':p.flags&2?' · sprint':p.flags&1?' · crouch':'');
    });
    if(lastShown!==cursor){
        rows.forEach((r,i)=>r.className=i===cursor-1?'now':i<cursor?'done':'');
        if(cursor) $('feed').scrollTop=rows[cursor-1].offsetTop-rows[0].offsetTop-64;
        else $('feed').scrollTop=0;
        lastShown=cursor;
    }
    $('time').textContent=clock(tick)+' / '+clock(duration);
    $('tick').textContent='T '+tick+(report?'  /  '+(tick===report.flagTick?'FLAG':tick<report.flagTick?'PRE':'POST'):'');
    $('slider').value=tick;
}
function pause(){ playing=false;$('play').textContent='Play' }
function seek(n){pause();tick=Math.min(duration,Math.max(0,Math.round(n)));draw()}
function play(){
    if(playing)return pause();
    if(tick===duration)tick=0;
    playing=true;$('play').textContent='Pause';originTick=tick;start=performance.now();
}
function loop(now){
    if(playing){
        const t=Math.min(duration,originTick+Math.floor(Math.max(0,now-start)*.02*+$('speed').value));
        if(t!==tick){tick=t;draw()}
        if(tick===duration)pause();
    }
    requestAnimationFrame(loop)
}
$('play').onclick=play;
$('prev').onclick=()=>seek(tick-1);$('next').onclick=()=>seek(tick+1);
$('slider').oninput=e=>seek(+e.target.value);
$('rotate').onclick=()=>{turn=(turn+1)%4;draw()};
$('follow').onchange=draw;
$('speed').onchange=()=>{originTick=tick;start=performance.now()};
addEventListener('keydown',e=>{
    if(['INPUT','SELECT','BUTTON'].includes(e.target.tagName))return;
    if(e.code==='Space'){e.preventDefault();play()}
    if(e.code==='ArrowLeft')seek(tick-1);
    if(e.code==='ArrowRight')seek(tick+1)
});
new ResizeObserver(draw).observe(canvas);
draw();requestAnimationFrame(loop);
