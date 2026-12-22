#!/usr/bin/env python3
# 重拍被转场遮罩压暗的图鉴主屏与 extras（三视口）
import json, pathlib, sys
HERE=pathlib.Path(__file__).resolve(); ROOT=HERE.parents[2]; sys.path.insert(0,str(ROOT/'tools'/'ui_snapshots')); import run as R
from playwright.sync_api import sync_playwright
BASE='http://127.0.0.1:8125'; SHOTS=ROOT/'docs'/'P24'/'u2'/'shots'
VPS=[('1280x720',{'width':1280,'height':720}),('960x540',{'width':960,'height':540}),('844x390',{'width':844,'height':390})]
career=json.loads((ROOT/'docs'/'P24'/'u2'/'ui_probe.json').read_text()) if False else {"v":6,"runs":8,"wins":3,"bestKills":186,"bestScore":4410,"bestTime":180,"bestCombo":12,"bestDps":412,"deathsByCause":{"shark":2,"storm":1},"bossKills":2,"streak":1,"bestStreak":2,"seenAll":True,"seenW":[],"seenE":[],"updatedAt":1,"recent":[{"w":1,"k":186,"s":4410,"t":180,"c":"win","sh":"sail","wp":["舷侧火炮","霜铳","灯笼"],"ev":["双碑镇海"],"rl":217,"bk":1,"ex":"灯下 · 退潮线"},{"w":0,"k":91,"s":2300,"t":118.4,"c":"shark","sh":"ram","wp":["舷侧火炮","深水炸弹"],"ev":[],"rl":91,"bk":0,"ex":"血月"},{"w":1,"k":142,"s":3900,"t":180,"c":"win","sh":"lantern","wp":["舷侧火炮","灯笼"],"ev":["灯海长明"],"rl":172,"bk":1,"ex":""},{"w":0,"k":33,"s":800,"t":61.2,"c":"storm","sh":"icebreaker","wp":["舷侧火炮"],"ev":[],"rl":33,"bk":0,"ex":""},{"w":0,"k":10,"s":240,"t":22.1,"c":"fish","sh":"fisher","wp":["舷侧火炮"],"ev":[],"rl":10,"bk":0,"ex":""}]}
archive={"v":2,"runs":8,"wins":3,"bestKills":186,"bestScore":4410,"bestTime":180,"bossKills":2,"fish":{"minnow":4,"swift":3,"puffer":2},"bosses":{"reef":1,"ice":1,"trench":1},"weapons":{"broadside":8,"frostlance":3,"tidestele":2,"lantern":4,"trawl":3},"evolutions":{"双碑镇海":1,"灯海长明":1,"冰河贯潮":1},"items":{"bloodpact":1,"moonmirror":1,"lanternoil":2},"maps":{"lagoon":4,"strait":2,"abyss":1,"vortex":1,"isles":2},"ach":{"first_win":{"at":1,"run":1},"first_evolve":{"at":2,"run":2}},"mastery":{"sail":720,"ram":310,"lantern":520},"tide":{"lagoon":[3,1,0],"strait":[2,1,0]},"challenge":{},"notes":{},"endgame":{},"contracts":3,"updatedAt":1,"ships":{},"anomalies":{},"spectacles":{},"enemies":{}}
EX={
 'settings':"m.showSettings=true; g.render(); g.render();",
 'modes':"m._normalizeMode(); m.showModes=true; m._layoutModes&&m._layoutModes(); g.render(); g.render();",
 'daily':"m.showDaily=true; g.render(); g.render();",
 'board':"m.showBoard=true; g.render(); g.render();",
 'more':"m.showMore=true; g.render(); g.render();",
 'prep':"m.openPrep({from:'menu'}); g.render(); g.render();",
 'history':"m.showCodex=true; m._codexSelectTab(5); g.render(); g.render();",
 'goals':"m.showBoard=true; g.render(); g.render();",
}
with sync_playwright() as pw:
 b=R.launch(pw)
 for vpn,vp in VPS:
  ctx=b.new_context(viewport=vp,device_scale_factor=1,has_touch=True); page=ctx.new_page(); page.add_init_script(R.PRNG_JS)
  page.goto(f'{BASE}/preview.html?seed=scan0&tlm=off&fix={vpn}',wait_until='load'); page.wait_for_function('window.__game && window.__game._worldReady',timeout=120000)
  page.evaluate("(D)=>{localStorage.setItem('nuchaogufan_career_v1',JSON.stringify(JSON.stringify(D.c)));localStorage.setItem('nuchaogufan_archive_v1',JSON.stringify(JSON.stringify(D.a)));}",{'c':career,'a':archive})
  page.reload(wait_until='load'); page.wait_for_function('window.__game && window.__game._worldReady',timeout=120000); page.add_style_tag(content='#hud,#__err{display:none!important}')
  R.setup_screen(page,'codex'); page.evaluate("()=>{const g=window.__game,m=g.menu; g._menuTrans=null; g.fade=0; g.running=false; m.codexTab=0; m._codexSelectTab(0); g.render(); g.render();}"); page.wait_for_timeout(250)
  R.capture(page, SHOTS/f'u2_codex_{vpn}.png')
  for en, js in EX.items():
   page.evaluate("()=>{const g=window.__game,m=g.menu; g.running=false; g._toMenu(); g._menuTrans=null; g.fade=0; g.fadeOut=0; g.slowmo=0; g.hitstop=0; m._closeModals(); m.time=4; if(g.result) g.result.active=false;}")
   if en=='history' or en=='prep': page.evaluate("()=>{const g=window.__game,m=g.menu; m.archive&&m.archive.reload&&m.archive.reload(); try{m.career=null;}catch(e){} }")
   page.evaluate("()=>{const g=window.__game,m=g.menu; "+js+"}")
   page.wait_for_timeout(160); R.capture(page, SHOTS/f'u2_{en}_{vpn}.png')
  print('done',vpn); ctx.close()
 b.close()
