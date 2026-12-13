// Interactive model of the Waterfall Engine's rules: only ask for what is missing, cheapest first,
// stop early, respect a spending cap, never throw away partial results. Providers and contacts are fictional.
(function(){
  var PROV=[{id:'A',name:'Provider A',cost:.02},{id:'B',name:'Provider B',cost:.03},{id:'C',name:'Provider C',cost:.05}];
  var F=['email','title','phone','linkedin'];
  var CON=[
    {n:'Jane Doe, Acme Robotics',cache:[],A:['email','title'],B:['phone'],C:['linkedin','title'],ver:'deliverable'},
    {n:'Sam Lee, Brightpath',cache:[],A:['email'],B:['phone','title'],C:['linkedin'],ver:'risky'},
    {n:'Priya Nair, Cobalt Labs',cache:['email','title'],A:[],B:['phone'],C:['linkedin'],ver:'deliverable'},
    {n:'Tom Becker, Delta Grid',cache:[],A:['title'],B:[],C:['email','phone','linkedin'],ver:'unknown'},
    {n:'Ana Ruiz, Echo Health',cache:[],A:['email','title','linkedin'],B:['phone'],C:[],ver:'deliverable'}];
  var $=function(r,s){return r.querySelector(s)};
  window.initWaterfall=function(root){
    var req=root.querySelectorAll('.wf-req'),cap=$(root,'#wf-cap'),capv=$(root,'#wf-capv'),cache=$(root,'#wf-cache'),out=$(root,'#wf-out'),sum=$(root,'#wf-sum');
    function run(){
      var need=[].filter.call(req,function(c){return c.checked}).map(function(c){return c.value}),budget=+cap.value,use=cache.checked,tot=0,naive=0,rows='';
      capv.textContent='$'+budget.toFixed(2);
      CON.forEach(function(c){
        var have=use?c.cache.filter(function(f){return need.indexOf(f)>=0}):[],miss=need.filter(function(f){return have.indexOf(f)<0}),cost=0,log=[];
        naive+=.10;
        if(have.length)log.push('<span class="tg g">cache: '+have.join(', ')+' ($0.00)</span>');
        for(var i=0;i<PROV.length;i++){
          if(!miss.length){log.push('<span class="tg g">stopped early, nothing missing</span>');break}
          var p=PROV[i];
          if(cost+p.cost>budget+1e-9){log.push('<span class="tg a">halted: '+p.name+' would pass the cap</span>');break}
          cost+=p.cost;var got=c[p.id].filter(function(f){return miss.indexOf(f)>=0});
          miss=miss.filter(function(f){return got.indexOf(f)<0});have=have.concat(got);
          log.push('<span class="tg">'+p.name+' $'+p.cost.toFixed(2)+': '+(got.length?'+'+got.join(', +'):'nothing new')+'</span>');
        }
        tot+=cost;var emailOk=have.indexOf('email')>=0;
        rows+='<tr><td><b>'+c.n+'</b></td><td>'+log.join('')+'</td><td>$'+cost.toFixed(2)+'</td><td>'+have.map(function(f){return'<span class="tg g">'+f+'</span>'}).join('')+miss.map(function(f){return'<span class="tg r">missing '+f+'</span>'}).join('')+(emailOk?'<br><span class="tg '+(c.ver==='deliverable'?'g':c.ver==='risky'?'a':'r')+'">email: '+c.ver+'</span>':'')+'</td></tr>';
      });
      out.innerHTML='<div class="scroll"><table class="t"><tr><th>Contact</th><th>What happened</th><th>Cost</th><th>Result</th></tr>'+rows+'</table></div>';
      sum.innerHTML='Waterfall spend <b>$'+tot.toFixed(2)+'</b> &nbsp;vs&nbsp; asking every provider about every contact <b>$'+naive.toFixed(2)+'</b> &nbsp;&rarr;&nbsp; <b style="color:#fff">saved $'+(naive-tot).toFixed(2)+'</b>';
    }
    root.addEventListener('input',run);root.addEventListener('change',run);run();
  };
})();
