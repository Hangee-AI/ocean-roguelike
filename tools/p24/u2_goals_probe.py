#!/usr/bin/env python3
# P24-29 目标页聚合：四视口实拍 + 真实点击流（入口/领取/跳成就/关闭/点外关）+ 坏档提示截图
import json, pathlib, sys, time
HERE=pathlib.Path(__file__).resolve(); ROOT=HERE.parents[2]; sys.path.insert(0,str(ROOT/'tools'/'ui_snapshots')); import run as R
from playwright.sync_api import sync_playwright
BASE='http://127.0.0.1:8125'; SHOTS=ROOT/'docs'/'P24'/'u2'/'shots'; OUT=ROOT/'docs'/'P24'/'u2'
VPS=[('1280x720',{'width':1280,'height':720}),('960x540',{'width':960,'height':540}),('844x390',{'width':844,'height':390}),('390x844',{'width':390,'height':844})]
CAREER={"v":6,"runs":12,"wins":5,"bestKills":186,"bestScore":4410,"bestTime":180,"bestCombo":12,"bestDps":412,"deathsByCause":{"shark":2,"storm":1},"bossKills":4,"streak":1,"bestStreak":2,"seenAll":True,"seenW":[],"seenE":[],"updatedAt":1,"recent":[{"w":1,"k":186,"s":4410,"t":180,"c":"win","sh":"sail","wp":["舷侧火炮","霜铳","灯笼"],"ev":["双碑镇海"],"rl":217,"bk":1,"ex":"灯下 · 退潮线","evn":["风暴眼"],"sp":["灯塔"],"dpk":412},{"w":0,"k":91,"s":2300,"t":118.4,"c":"shark","sh":"ram","wp":["舷侧火炮","深水炸弹"],"ev":[],"rl":91,"bk":0,"ex":"血月"}]}
ARCHIVE={"v":2,"runs":12,"wins":5,"bestKills":186,"bestScore":4410,"bestTime":180,"bossKills":4,"fish":{"minnow":4,"swift":3,"puffer":2},"bosses":{"reef":1,"ice":1,"trench":1},"weapons":{"broadside":8,"frostlance":3,"tidestele":2,"lantern":4,"trawl":3},"evolutions":{"双碑镇海":1,"灯海长明":1,"冰河贯潮":1},"items":{"bloodpact":1,"moonmirror":1,"lanternoil":2},"maps":{"lagoon":4,"strait":2,"abyss":1,"vortex":1,"isles":2},"ach":{"first_win":{"at":1,"run":1},"first_evolve":{"at":2,"run":2}},"mastery":{"sail":720,"ram":310,"lantern":520},"tide":{"lagoon":[3,1,0],"strait":[2,1,0]},"challenge":{},"notes":{},"endgame":{},"contracts":3,"updatedAt":1,"ships":{},"anomalies":{},"spectacles":{},"enemies":{}}
WORLD={"v":2,"regions":{"lagoon":{"state":"cleared","progress":6,"cleared":True,"boss":True,"firstClear":True,"clears":3},"strait":{"state":"cleared","progress":6,"cleared":True,"boss":True,"firstClear":True,"clears":1},"abyss":{"state":"located","progress":2,"cleared":False,"boss":False,"firstClear":False,"clears":0},"vortex":{"state":"unknown","progress":0,"cleared":False,"boss":False,"firstClear":False,"clears":0},"isles":{"state":"unknown","progress":0,"cleared":False,"boss":False,"firstClear":False,"clears":0}},"clues":{"frag_lagoon":3},"blueprints":[],"story":{"chapter":1,"stage":2,"ending":False,"nodes":[]},"pity":{"clueMiss":1},"daily":{},"tide":{"lagoon":2,"strait":1,"abyss":0,"vortex":0,"isles":0},"updatedAt":1}

def open_page(browser, vp, tag='goals', save=True, corrupt=False):
    ctx=browser.new_context(viewport=vp,device_scale_factor=1,has_touch=True); page=ctx.new_page(); page.add_init_script(R.PRNG_JS)
    errs=[]; page.on('pageerror', lambda e: errs.append('pageerror: '+str(e))); page.on('console', lambda m: errs.append('console: '+m.text) if m.type=='error' else None)
    page.goto(f'{BASE}/preview.html?seed={tag}&tlm=off&t={time.time_ns()}', wait_until='load'); page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
    if corrupt:
        page.evaluate("()=>{ localStorage.setItem('nuchaogufan_career_v1','{broken'); localStorage.setItem('nuchaogufan_archive_v1','not-json'); localStorage.setItem('nuchaogufan_daily_v1','{oops'); }")
        page.reload(wait_until='load'); page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
    elif save:
        page.evaluate("""(D)=>{ const day=(()=>{const d=new Date(); return ''+d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0');})();
          const daily={v:1,day,runs:3,kills:88,evolve:1,claimed:{},updatedAt:Date.now()};
          const w=(k,o)=>localStorage.setItem(k,JSON.stringify(JSON.stringify(o)));
          w('nuchaogufan_career_v1',D.c); w('nuchaogufan_archive_v1',D.a); w('nuchaogufan_world_v1',D.w); w('nuchaogufan_daily_v1',daily);
        }""", {'c':CAREER,'a':ARCHIVE,'w':WORLD})
        page.reload(wait_until='load'); page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
    page.add_style_tag(content='#hud,#__err{display:none!important}')
    page.evaluate("""()=>{const g=window.__game,m=g.menu; g.scene='menu'; g.running=false; g._menuTrans=null; g.fade=0; g.fadeOut=0; g.slowmo=0; g.hitstop=0; if(g.result) g.result.active=false;
      m._closeModals(); m.time=4; m.bg&&(m.bg._artAt=0); try{m.archive&&m.archive.reload&&m.archive.reload();}catch(e){} try{m.career=null;}catch(e){} m._layout&&m._layout(); g.render(); g.render();}""")
    return ctx, page, errs

def btn(page, bid):
    return page.evaluate("(id)=>{const m=window.__game.menu; const b=(m.buttons||[]).find(b=>b.id===id); return b?{x:b.x,y:b.y,w:b.w,h:b.h,label:b.label}:null;}", bid)

def click_xy(page, x, y):
    page.mouse.click(x, y); page.wait_for_timeout(120)
    page.evaluate("()=>{const g=window.__game; g.render(); g.render();}")

def main():
    data={'generatedAt':time.strftime('%Y-%m-%d %H:%M:%S'),'viewports':{},'flow':{},'corrupt':{},'errors':[]}
    with sync_playwright() as pw:
        b=R.launch(pw)
        for vpn,vp in VPS:
            ctx,page,errs=open_page(b,vp,'goals-'+vpn)
            gb=btn(page,'goals')
            page.wait_for_timeout(120); R.capture(page, SHOTS/f'u2_menu_goals_{vpn}.png')
            info={'goalsButton':gb}
            if gb:
                click_xy(page, gb['x']+gb['w']/2, gb['y']+gb['h']/2)
            info['openedByClick']=page.evaluate("()=>!!window.__game.menu.showGoals")
            if not info['openedByClick']:
                page.evaluate("()=>{const m=window.__game.menu; m.showGoals=true; m._layoutGoals(); m.goalsMsg=''; window.__game.render(); window.__game.render();}")
                info['fallbackOpened']=True
            page.wait_for_timeout(140); R.capture(page, SHOTS/f'u2_goals_{vpn}.png')
            info['layout']=page.evaluate("""()=>{const g=window.__game,m=g.menu; const p=m._goalsPanel; return {w:g.viewW||m.w,h:g.viewH||m.h,panel:p,cells:m._goalsCells,compact:m._goalsCompact,portrait:m._portrait,claim:m._goalsClaim,achBtn:m._goalsAchBtn,
              panelInView:!!p&&p.x>=0&&p.y>=0&&p.x+p.w<=m.w+0.5&&p.y+p.h<=m.h+0.5, summary:(()=>{try{const s=m.daily.summary(); return {done:s.done,total:s.total,claimable:s.claimable,reward:s.reward,items:s.items.map(i=>({label:i.label,cur:i.cur,target:i.target,done:i.done}))};}catch(e){return String(e);}})()};}""")
            data['viewports'][vpn]=info; data['errors']+=errs
            print('VP',vpn,'clickOpen',info['openedByClick'],'panelInView',info['layout'].get('panelInView'),'compact',info['layout'].get('compact'),'portrait',info['layout'].get('portrait'),'errs',len(errs))
            ctx.close()

        # 交互流 1280x720
        ctx,page,errs=open_page(b,{'width':1280,'height':720},'goalsflow')
        gb=btn(page,'goals'); click_xy(page, gb['x']+gb['w']/2, gb['y']+gb['h']/2)
        fl={'openedByClick':page.evaluate("()=>!!window.__game.menu.showGoals")}
        fl['before']=page.evaluate("()=>{const m=window.__game.menu; const s=m.daily.summary(); return {claimable:s.claimable,reward:s.reward,relics:m.meta.relics,msg:m.goalsMsg};}")
        cl=page.evaluate("()=>window.__game.menu._goalsClaim")
        click_xy(page, cl['x']+cl['w']/2, cl['y']+cl['h']/2)
        page.wait_for_timeout(160); R.capture(page, SHOTS/'u2_goals_claimed_1280x720.png')
        fl['afterClaim']=page.evaluate("()=>{const g=window.__game,m=g.menu; const s=m.daily.summary(); return {claimable:s.claimable,claimed:s.items.filter(i=>i.claimed).length,relics:m.meta.relics,msg:m.goalsMsg,stillGoals:!!m.showGoals};}")
        # 领取后再次点击（无可领取）不应崩/不应加遗物
        click_xy(page, cl['x']+cl['w']/2, cl['y']+cl['h']/2)
        fl['afterSecondClaim']=page.evaluate("()=>{const m=window.__game.menu; return {relics:m.meta.relics,msg:m.goalsMsg};}")
        ach=page.evaluate("()=>window.__game.menu._goalsAchBtn")
        click_xy(page, ach['x']+ach['w']/2, ach['y']+ach['h']/2)
        fl['afterAchClick']=page.evaluate("()=>{const g=window.__game,m=g.menu; g.render(); g.render(); return {showGoals:!!m.showGoals,showCodex:!!m.showCodex,codexTab:m.codexTab};}")
        page.wait_for_timeout(140); R.capture(page, SHOTS/'u2_goals_to_achievements_1280x720.png')
        # 重开目标页 → 关闭按钮；再重开 → 点面板外
        page.evaluate("()=>{const g=window.__game,m=g.menu; m.showCodex=false; m._closeModals(); m.time=4; g.scene='menu'; g.running=false; g._menuTrans=null; g.fade=0; g.render();}")
        gb=btn(page,'goals'); click_xy(page, gb['x']+gb['w']/2, gb['y']+gb['h']/2)
        fl['reopened']=page.evaluate("()=>!!window.__game.menu.showGoals")
        cls=page.evaluate("()=>window.__game.menu._goalsClose"); click_xy(page, cls['x']+cls['w']/2, cls['y']+cls['h']/2)
        fl['closedByX']=page.evaluate("()=>!window.__game.menu.showGoals")
        click_xy(page, gb['x']+gb['w']/2, gb['y']+gb['h']/2)
        page.mouse.click(8, 8); page.wait_for_timeout(120)
        fl['closedByOutside']=page.evaluate("()=>!window.__game.menu.showGoals")
        # 键盘/菜单切换：打开目标后点其他页脚入口（如每日）应切换而非叠加
        click_xy(page, gb['x']+gb['w']/2, gb['y']+gb['h']/2)
        db=btn(page,'daily'); click_xy(page, db['x']+db['w']/2, db['y']+db['h']/2)
        fl['switchToDaily']=page.evaluate("()=>{const m=window.__game.menu; return {showGoals:!!m.showGoals,showDaily:!!m.showDaily};}")
        data['flow']=fl; data['errors']+=errs; ctx.close()

        # 坏档提示实拍
        ctx,page,errs=open_page(b,{'width':1280,'height':720},'goalscorrupt',save=False,corrupt=True)
        page.wait_for_timeout(200); R.capture(page, SHOTS/'u2_corrupt_notice_1280x720.png')
        data['corrupt']={'errors':errs,'notice':page.evaluate("()=>{const g=window.__game; return {scene:g.scene, storageNotice: (window.__saveNotices||null), menuReady: !!g.menu};}")}
        ctx.close(); b.close()
    (OUT/'goals_probe.json').write_text(json.dumps(data,ensure_ascii=False,indent=2))
    print('FLOW', json.dumps(data['flow'],ensure_ascii=False))
    print('WROTE goals_probe.json errors', len(data['errors']))

if __name__=='__main__': main()
