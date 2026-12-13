// Port of the Signal Engine's deterministic scoring (lib/scoring/engine.ts). No AI involved.
(function(){
  var STR={funding:90,hiring:70,expansion:65,leadership_change:60,product_launch:50,tech_adoption:55,news_mention:30,other:20};
  var WEAK=['news_mention','other'],WIN=45,STEP=10,MAXB=20;
  var clamp=function(n){return Math.max(0,Math.min(100,n))};
  var CO=[
    {name:'Northwind Metrics',industry:'SaaS',emp:45,country:'US',funding:12e6,tech:['HubSpot'],sig:[['funding',6],['hiring',12],['product_launch',20]]},
    {name:'Orbit Pay',industry:'Fintech',emp:150,country:'US',funding:60e6,tech:['Salesforce'],sig:[['leadership_change',15],['expansion',25],['hiring',9]]},
    {name:'Brightloop Health',industry:'Healthcare',emp:80,country:'US',funding:25e6,tech:[],sig:[['hiring',5],['funding',40]]},
    {name:'Paperplane AI',industry:'SaaS',emp:12,country:'UK',funding:3e6,tech:[],sig:[['product_launch',3]]},
    {name:'Lumen Freight',industry:'Logistics',emp:300,country:'US',funding:null,tech:[],sig:[['news_mention',60]]},
    {name:'Kiln Studio',industry:'Media',emp:8,country:'DE',funding:null,tech:[],sig:[['other',100]]}
  ];
  function score(c,icp){
    var f={};
    f.industry=icp.ind.length===0?[100,'any industry']:(icp.ind.indexOf(c.industry)>=0?[100,'"'+c.industry+'" is a target industry']:[10,'"'+c.industry+'" is not a target industry']);
    var lo=icp.minE,hi=icp.maxE;
    f.employee=(c.emp>=lo&&c.emp<=hi)?[100,c.emp+' employees is inside '+lo+'-'+hi]:(function(){var d=c.emp<lo?lo-c.emp:c.emp-hi,ref=hi||1;return[clamp(100-(d/ref)*100),c.emp+' employees is outside '+lo+'-'+hi]})();
    f.geography=icp.geo==='any'?[100,'any location']:(c.country===icp.geo?[100,'located in '+c.country]:[10,'located in '+c.country+', outside target']);
    f.funding=icp.minF===0?[100,'no minimum funding']:(c.funding==null?[40,'funding unknown, partial credit']:(c.funding>=icp.minF?[100,'$'+(c.funding/1e6)+'M meets the minimum']:[clamp(c.funding/icp.minF*100),'$'+(c.funding/1e6)+'M is below the minimum']));
    f.technology=[100,'no required technologies set'];
    var sg=c.sig;
    var strongest=sg.reduce(function(m,s){return Math.max(m,STR[s[0]])},0),stype=sg.filter(function(s){return STR[s[0]]===strongest})[0][0];
    var kinds={};sg.forEach(function(s){if(WEAK.indexOf(s[0])<0&&s[1]<=WIN)kinds[s[0]]=1});var k=Object.keys(kinds).length,bonus=Math.min(MAXB,Math.max(0,k-1)*STEP);
    f.signal_strength=[Math.min(100,strongest+bonus),'strongest signal is "'+stype+'" ('+strongest+'/100)'+(bonus?', +'+bonus+' because '+k+' kinds landed in '+WIN+' days':'')];
    var age=Math.min.apply(null,sg.map(function(s){return s[1]}));
    f.signal_recency=[age<=7?100:age<=30?70:age<=90?40:15,'most recent signal is '+age+' days old'];
    var fit=0,intent=0,rec=0,reasons=[];
    Object.keys(f).forEach(function(key){var pts=f[key][0]/100*icp.w[key];reasons.push(key.replace('_',' ')+': '+pts.toFixed(1)+' of '+icp.w[key]+' ('+f[key][1]+')');
      if(key==='signal_strength')intent+=pts;else if(key==='signal_recency')rec+=pts;else fit+=pts});
    var total=fit+intent+rec;return{fit:fit,intent:intent,rec:rec,total:total,q:total>=icp.thr,reasons:reasons,stype:stype};
  }
  window.initScoring=function(root){
    var W={industry:15,employee:10,geography:5,funding:10,signal_strength:35,signal_recency:25};
    var sl=root.querySelector('#sc-sliders'),list=root.querySelector('#sc-list');
    Object.keys(W).forEach(function(k){var d=document.createElement('div');d.className='sl';d.innerHTML='<span>'+k.replace('_',' ')+'</span><input type="range" min="0" max="50" value="'+W[k]+'" data-k="'+k+'"><b>'+W[k]+'</b>';sl.appendChild(d)});
    function icp(){var w={technology:0};[].forEach.call(sl.querySelectorAll('input'),function(i){w[i.dataset.k]=+i.value;i.nextSibling.textContent=i.value});
      var ind=[].filter.call(root.querySelectorAll('.sc-ind'),function(c){return c.checked}).map(function(c){return c.value});
      return{ind:ind,minE:+root.querySelector('#sc-min').value||0,maxE:+root.querySelector('#sc-max').value||1e9,geo:root.querySelector('#sc-geo').value,minF:+root.querySelector('#sc-fund').value,thr:+root.querySelector('#sc-thr').value,w:w}}
    function render(){
      var cfg=icp();root.querySelector('#sc-thr-v').textContent=cfg.thr;
      var rows=CO.map(function(c){return{c:c,s:score(c,cfg)}}).sort(function(a,b){return b.s.total-a.s.total});
      var max=Object.keys(cfg.w).reduce(function(a,k){return a+cfg.w[k]},0)||1;
      list.innerHTML=rows.map(function(r){var s=r.s,p=function(x){return(x/max*100).toFixed(1)};
        return '<div class="co"><div class="top"><b>'+r.c.name+'</b><span><span class="q '+(s.q?'y':'n')+'">'+(s.q?'Qualified':'Below the bar')+'</span> &nbsp;<b style="font-size:26px">'+s.total.toFixed(0)+'</b><span style="color:#a8a8a8"> / '+max+'</span></span></div>'
        +'<div class="bar"><i class="f" style="width:'+p(s.fit)+'%"></i><i class="t" style="width:'+p(s.intent)+'%"></i><i class="r" style="width:'+p(s.rec)+'%"></i></div>'
        +'<div class="why">'+r.c.industry+' · '+r.c.emp+' people · '+r.c.sig.map(function(x){return x[0].replace('_',' ')+' '+x[1]+'d ago'}).join(', ')+'</div>'
        +'<details class="rs"><summary>Why this score</summary><ul>'+s.reasons.map(function(x){return'<li>'+x+'</li>'}).join('')+'</ul></details></div>'}).join('');
    }
    root.addEventListener('input',render);root.addEventListener('change',render);render();
  };
})();
