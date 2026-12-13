// Port of the Content Agent's number check and copied-text check (src/lib/critic/deterministic.ts).
(function(){
  var NUM=/(\$)?(\d[\d,]*(?:\.\d+)?)\s?(%|x\b|k\b|m\b|b\b)?/gi;
  var norm=function(s){return s.replace(/,/g,'').replace(/\.0+$/,'')};
  function classify(draft,grounding){
    var known={};grounding.forEach(function(t){var m;NUM.lastIndex=0;while((m=NUM.exec(t)))known[norm(m[2])]=1});
    var out=[],m;NUM.lastIndex=0;
    while((m=NUM.exec(draft))){
      var v=norm(m[2]),n=Number(v),suffix=m[3],dollar=m[1];
      var isYear=!suffix&&!dollar&&Number.isInteger(n)&&n>=1900&&n<=2100;
      var meaningful=!!suffix||!!dollar||v.indexOf('.')>=0||n>=10;
      var kind=(!meaningful||isYear)?'skip':(known[v]?'ok':'bad');
      out.push({start:m.index,end:m.index+m[0].length,text:m[0].trim(),kind:kind,why:isYear?'a year':(!meaningful?'a small number, treated as structure':'')});
    }
    return out;
  }
  function words(t){return (t.toLowerCase().match(/[a-z0-9']+/g)||[])}
  function longestRun(a,b){
    var A=words(a),B=words(b),N=8;if(A.length<N||B.length<N)return{n:0};
    var idx={};for(var j=0;j+N<=B.length;j++){var g=B.slice(j,j+N).join(' ');(idx[g]=idx[g]||[]).push(j)}
    var best=0,at=-1;
    for(var i=0;i+N<=A.length;i++){var s=idx[A.slice(i,i+N).join(' ')];if(!s)continue;
      for(var k=0;k<s.length;k++){var r=N;while(i+r<A.length&&s[k]+r<B.length&&A[i+r]===B[s[k]+r])r++;if(r>best){best=r;at=i}}}
    return{n:best,from:at};
  }
  var esc=function(s){return s.replace(/[&<>]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;'}[c]})};
  window.initFactCheck=function(root){
    var src=root.querySelector('#fc-src'),dr=root.querySelector('#fc-draft'),out=root.querySelector('#fc-out'),res=root.querySelector('#fc-res');
    var BAD="Replies jump 47% when you follow up within the hour. In one test of 120 accounts, reply rates rose 12%. They also posted 3 sales roles in 2026.";
    var GOOD="Replies rose 12% when teams followed up within the hour, in one test of 120 accounts. They also posted 3 sales roles in 2026.";
    var SRC="A small test of 120 accounts found reply rates rose by 12% after teams started following up within an hour. The company also posted 3 new sales roles in March 2026 and raised $4.5M in seed funding.";
    function run(){
      var d=dr.value,spans=classify(d,[src.value,'']);
      var html='',pos=0;spans.forEach(function(s){html+=esc(d.slice(pos,s.start));
        html+=s.kind==='skip'?esc(d.slice(s.start,s.end)):'<mark class="'+s.kind+'">'+esc(d.slice(s.start,s.end))+'</mark>';pos=s.end});
      html+=esc(d.slice(pos));out.innerHTML=html||'<span style="opacity:.5">Type a draft above</span>';
      var bad=spans.filter(function(s){return s.kind==='bad'}),ok=spans.filter(function(s){return s.kind==='ok'}),sk=spans.filter(function(s){return s.kind==='skip'});
      var run=longestRun(d,src.value),li='';
      bad.forEach(function(s){li+='<li class="bad"><b>'+esc(s.text)+'</b> is not in any source. It may be invented. Check it or cut it.</li>'});
      ok.forEach(function(s){li+='<li class="ok"><b>'+esc(s.text)+'</b> appears in the sources.</li>'});
      sk.forEach(function(s){li+='<li><b>'+esc(s.text)+'</b> ignored ('+s.why+').</li>'});
      li+=run.n>=8?'<li class="bad">Copied text: the draft shares a run of <b>'+run.n+' words</b> with the sources. Rewrite it in your own words.</li>':'<li class="ok">No copied text found (needs a shared run of 8+ words to trigger).</li>';
      res.innerHTML=li;
    }
    root.querySelector('#fc-bad').onclick=function(){dr.value=BAD;run()};
    root.querySelector('#fc-good').onclick=function(){dr.value=GOOD;run()};
    root.querySelector('#fc-copy').onclick=function(){dr.value=src.value.split('. ').slice(0,2).join('. ')+'.';run()};
    src.value=SRC;dr.value=BAD;src.oninput=run;dr.oninput=run;run();
  };
})();
