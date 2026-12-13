// Anatomy of one campaign (fictional company) + the contact-list pipeline on fictional rows.
(function(){
  var FILES=[
   ['01_company.json','{\n  "company": "Northwind Metrics (fictional)",\n  "sells": "Product analytics for small teams",\n  "pricing": "Free tier, paid from $29 per seat",\n  "claims": [\n    {"claim": "Raised a seed round", "source": "https://example.com/news/northwind-seed"},\n    {"claim": "Hiring 2 sales roles", "source": "https://example.com/jobs/northwind"}\n  ]\n}\n// every claim carries a source link'],
   ['02_market.json','{\n  "tam": "companies with 10-200 staff that run a product team",\n  "math": "42,000 companies x $3,600 a year = $151M",\n  "segments": [\n    {"name": "Seed-stage SaaS", "score": 8},\n    {"name": "Agencies", "score": 5},\n    {"name": "Fintech", "score": 4}\n  ],\n  "competitors": ["Tool A", "Tool B"]\n}\n// the arithmetic is shown, not just the answer'],
   ['03_persona.json','{\n  "buyer": "Head of Growth at a seed-stage SaaS company",\n  "pains": ["Cannot tell which feature drives sign-ups", "Reports take a day to build"],\n  "cost_of_pain": "About 6 hours a week of a senior person"\n}'],
   ['04_angle.md','Three candidate angles\n1. The Blind Funnel: you cannot see where sign-ups drop\n2. The Report Tax: a day lost each week\n3. The Hiring Signal: you are hiring sales before you can measure it\n\nChosen: The Blind Funnel\nWhy: it names a cost the buyer already feels, and it can be checked on their own site.'],
   ['05_copy.md','Email 1 (62 words): one finding about their funnel, one question.\nEmail 2 (48 words): the proof, a link to the campaign page.\nEmail 3 (35 words): a polite close.\n\nAlternate opener, list plan and keywords included.\n// checked for word counts and banned phrases by a script'],
   ['campaign.html','A one-page site made for this company only:\n- the finding, in plain words\n- the numbers and where they came from\n- a small mock-up of the fix\n- one button: reply to book a call\n\nIt is a local file. It is sent as a link or a PDF, never published.'],
   ['MESSAGE.md','Talking points for a call:\n- The finding\n- The proof\n- What was checked and what was not'],
   ['OUTREACH.md','For each named person: a short LinkedIn message and an email, ready to copy.\n(Nothing is sent automatically.)']];
  var LEADS=[
   {n:'Ava Chen',e:'ava@northwind.example'},{n:'Ava Chen',e:'ava@northwind.example'},{n:'Marco Reyes',e:''},
   {n:'Lena Park',e:'lena@brightpath.example',dnc:1},{n:'Omar Ali',e:'omar@kiln.example',risky:1},{n:'Zoe Grant',e:'zoe@orbit.example'}];
  var STEPS=[
   ['1. Add leads','Six rows come in from a CSV.'],
   ['2. Remove duplicates','Same person and email twice: one is dropped.'],
   ['3. Check the do-not-contact list','Anyone on the suppression list is blocked from being re-added.'],
   ['4. Fill the gaps','Missing emails are looked up. A found email is marked "found", not "verified".'],
   ['5. Verify emails','Each email is checked. Risky ones are flagged.'],
   ['6. Split the list','Ready to send, or needs a human decision (with the reason).']];
  window.initCampaign=function(root){
    var tabs=root.querySelector('#cp-tabs'),pre=root.querySelector('#cp-file');
    FILES.forEach(function(f,i){var b=document.createElement('button');b.className='btn'+(i?'':' on');b.textContent=f[0];b.onclick=function(){[].forEach.call(tabs.children,function(x){x.classList.remove('on')});b.classList.add('on');pre.textContent=f[1]};tabs.appendChild(b)});
    pre.textContent=FILES[0][1];
    var step=0,title=root.querySelector('#cp-st'),desc=root.querySelector('#cp-sd'),tb=root.querySelector('#cp-tb'),btn=root.querySelector('#cp-next'),rst=root.querySelector('#cp-reset');
    function draw(){
      var rows=LEADS.map(function(l,i){return{l:l,i:i,status:'',cls:''}}),removed=function(r){return r.removed};
      if(step>=1){rows[1].removed='duplicate';}
      if(step>=2){rows[3].removed='on do-not-contact list';}
      rows.forEach(function(r){var l=r.l,em=l.e;
        if(step>=3&&!em){em='marco@northwind.example';r.found=1}
        r.em=em;
        if(step>=4&&!r.removed){r.ver=r.found?'found, not verified':(l.risky?'risky':'verified');}
        if(step>=5&&!r.removed){r.ready=(r.ver==='verified');r.reason=r.found?'email found but not verified':(l.risky?'email is risky':'')}
      });
      var h='<tr><th>Name</th><th>Email</th><th>Status</th></tr>';
      rows.forEach(function(r){var st=r.removed?'<span class="tg r">removed: '+r.removed+'</span>':(step>=5?(r.ready?'<span class="tg g">READY TO SEND</span>':'<span class="tg a">NEEDS YOUR INPUT: '+r.reason+'</span>'):(r.ver?'<span class="tg '+(r.ver==='verified'?'g':'a')+'">'+r.ver+'</span>':''));
        h+='<tr style="'+(r.removed?'opacity:.45;text-decoration:line-through':'')+'"><td>'+r.l.n+'</td><td>'+(r.em||'<i style="opacity:.5">missing</i>')+'</td><td style="text-decoration:none">'+st+'</td></tr>'});
      tb.innerHTML=h;title.textContent=STEPS[step][0];desc.textContent=STEPS[step][1];btn.textContent=step<5?'Next step':'Done';btn.disabled=step>=5;
    }
    btn.onclick=function(){if(step<5){step++;draw()}};rst.onclick=function(){step=0;draw()};draw();
  };
})();
