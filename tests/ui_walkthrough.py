"""End-to-end UI walkthrough at iPhone sizes. Usage: python3 tests/ui_walkthrough.py WIDTH HEIGHT TAG (serve public/ on :8765 first)."""
import sys, os
from playwright.sync_api import sync_playwright
W, H, tag = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
out = '/tmp/shots'; os.makedirs(out, exist_ok=True)
errs, checks = [], []
def check(name, ok): checks.append((name, bool(ok)))
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': W, 'height': H}, device_scale_factor=2)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8765/')
    def shot(n): pg.wait_for_timeout(200); pg.screenshot(path=f'{out}/{tag}-{n}.png')
    def nxt(): pg.click('form[data-form="ob"] .foot .btn:not(.sec):not(.ghost)')
    nxt(); pg.fill('input[name=name]', 'Pranav'); nxt()
    pg.fill('input[name=salary]', '1.8L')
    check('unit preview shows full amount', '₹1,80,000' in pg.inner_text('.amtgrp .amtprev')); pg.wait_for_timeout(100); shot('05-income-units'); nxt()
    for k, v in [('Housing', '35K'), ('Food', '18k'), ('Transport', '80H'), ('Utilities', '6000'), ('Insurance', '3 K'), ('Other', '0.3L')]:
        pg.fill(f'input[name={k}]', v)
    nxt(); pg.fill('input[name=bank]', '150'); pg.select_option('select[name=bank__unit]', '1000'); pg.fill('input[name=efund]', '300000'); pg.fill('input[name=invest]', '1420000'); nxt()
    nxt(); nxt(); pg.wait_for_timeout(300)
    check('1.8 Lakh stored as ₹1,80,000', pg.evaluate('S.income[0].amount') == 18000000)
    check('150 Thousand stored as ₹1,50,000', pg.evaluate('S.assets[0].value') == 15000000)
    check('typed 35K/18k/80H/6000/3 K/0.3L stored right', pg.evaluate('S.expenses.map(function(e){return e.amount/100}).join(",")') == '35000,18000,8000,6000,3000,30000')
    pg.evaluate('''() => {
      S.purchases.push({id:'p1',name:'MacBook Pro',category:'Electronics',priority:'important',price:12000000,saved:2000000,status:'saving',desired:'2026-12'});
      S.purchases.push({id:'p2',name:'iPhone',category:'Electronics',priority:'lifestyle',price:12000000,saved:0,status:'wishlist',desired:'2027-01'});
      S.purchases.push({id:'p3',name:'Spiti trip',category:'Travel',priority:'lifestyle',price:6000000,saved:0,status:'wishlist',desired:'2027-03'});
      S.liabilities.push({id:'l1',name:'Personal loan',kind:'personalLoan',outstanding:22209100,emi:1106500,ratePct:14,startDate:'2023-09-05'});
      S.liabilities.push({id:'c1',name:'HDFC card',kind:'creditCard',outstanding:5000000,limit:20000000});
      S.sips.push({id:'s1',name:'Nifty 50 Index',amount:1000000,startDate:'2024-02-03',ratePct:12});
      S.expenses.push({id:'n1',amount:64900,category:'Entertainment',date:'2026-01-12',recurring:'monthly',subscription:true,note:'Netflix'});
      S.expenses.push({id:'f1',amount:1200000,category:'Food',date:'2026-08-15'},{id:'f2',amount:1200000,category:'Food',date:'2026-09-15'},{id:'f3',amount:1200000,category:'Food',date:'2026-10-15'});
      S.budgets={Food:1500000,Shopping:1000000,Entertainment:300000};
      save(); render();
    }''')
    shot('10-home')
    pg.evaluate("document.querySelector('.screen').scrollTop=9999"); shot('11-home-bottom')
    check('home shows Financial Overview', pg.locator('text=Financial Overview').count())
    check('compact amounts on home', pg.locator('.metric .mid', has_text='L').count() >= 1)
    # tap-to-reveal
    amt = pg.locator('.metrics .amt').first
    check('compact figures are tappable', amt.count())
    amt.click(); pg.wait_for_timeout(100)
    check('tap reveals full amount', '₹1,80,000' in pg.inner_text('.toast'))
    # planner
    pg.click('.tabbar [data-v=purchases]'); shot('20-planner')
    check('planner shows timing labels', pg.locator('.pill').count() >= 3)
    before = pg.evaluate("metrics().plan.plans.p2.recommendedMonth")
    pg.click('[data-act=seg][data-k=purchases][data-v=plan]'); shot('21-timeline')
    pg.click('[data-act=seg][data-k=purchases][data-v=wishlist]')
    pg.click('[data-act="pur:p2"]'); shot('22-feasibility')
    check('feasibility has 8 answers', pg.locator('.sheet .kv').count() >= 8)
    pg.click('.scrim', position={'x': 10, 'y': 10})
    # live refresh: add a new monthly expense and confirm the plan recalculates
    pg.click('.tabbar [data-v=money]'); pg.click('.fab')
    pg.fill('.sheet input[name=amount]', '25000'); pg.select_option('.sheet select[name=category]', 'Housing'); pg.select_option('.sheet select[name=recurring]', 'monthly')
    pg.fill('.sheet input[name=note]', 'Maintenance'); pg.click('.sheet button[type=submit]'); pg.wait_for_timeout(200)
    after = pg.evaluate("metrics().plan.plans.p2.recommendedMonth")
    check(f'purchase date recalculates on data change ({before} -> {after})', after is not None and before is not None and after > before)
    pg.click('[data-act=seg][data-k=money][data-v=budgets]'); shot('30-budgets')
    pg.click('[data-act=seg][data-k=money][data-v=liabilities]'); shot('31-debt')
    # Brain conversation with context
    pg.click('.tabbar [data-v=brain]')
    def ask(q):
        pg.fill('.inbox input', q); pg.press('.inbox input', 'Enter'); pg.wait_for_timeout(150)
    ask('Can I purchase a car next year?')
    check('brain asks for missing price', 'approximate price' in pg.inner_text('#chat'))
    ask('about 8 lakh'); ask('What if I increase my down payment by ₹1 lakh?')
    check('follow-up keeps context (loan scenario)', 'LOAN SCENARIO' in pg.inner_text('#chat').upper())
    shot('40-brain')
    ask('Can I afford a ₹2 lakh purchase in March?')
    t = pg.inner_text('#chat')
    for sec in ['RECOMMENDATION', 'HOW IT WAS CALCULATED', 'YOUR DATA', 'RISKS', 'ALTERNATIVES', 'NEXT STEP']:
        check('answer has ' + sec, sec in t.upper())
    ask('How much money will I have after six months?'); shot('41-brain-projection')
    check('projection chart shown', pg.locator('.msg.ai .chart').count() >= 1)
    pg.click('[data-act=brain-history]'); shot('42-history'); pg.click('.scrim', position={'x': 10, 'y': 10})
    # pushed pages
    pg.click('.tabbar [data-v=home]'); pg.click('[data-act=go-insights] >> nth=0'); shot('50-insights')
    check('insights show confidence', pg.locator('.conf').count() >= 1)
    pg.click('[data-act=pop]'); pg.click('[data-act=go-reports] >> nth=0'); shot('51-reports')
    pg.click('[data-act=pop]'); pg.click('[data-act=go-events] >> nth=0'); shot('52-events')
    check('events list EMI and subscription', 'Personal loan EMI' in pg.inner_text('.screen') and 'Netflix' in pg.inner_text('.screen'))
    pg.click('[data-act=pop]'); pg.click('[data-act=push][data-v=settings]'); shot('60-settings')
    pg.click('[data-act=fmt][data-v=full]'); pg.click('[data-act=pop]'); shot('61-home-full')
    check('full format shows ₹1,80,000', '₹1,80,000' in pg.inner_text('.screen'))
    pg.reload(); pg.wait_for_timeout(300)
    check('preference + data persist after reload', pg.evaluate("S.settings.displayFormat") == 'full' and pg.evaluate("S.brain.threads.length") == 1)
    over = pg.evaluate('''() => { var o=[]; document.querySelectorAll('.screen *').forEach(function(e){var r=e.getBoundingClientRect(); if(r.width && r.right>window.innerWidth+1 && !e.closest('.seg,.chips')) o.push(e.className||e.tagName);}); return o.slice(0,8);}''')
    check('no horizontal overflow', not over)
    b.close()
for n, ok in checks: print(('PASS ' if ok else 'FAIL ') + n)
print('page errors:', errs, '| overflow:', over)
