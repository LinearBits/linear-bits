const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(browser, predicate, label) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    if (await browser.evaluate(predicate)) return;
    await delay(100);
  }
  const state = await browser.evaluate(
    `({path:location.pathname+location.hash,home:document.querySelector('.lp-scroll')?.scrollTop,about:document.querySelector('[data-surface="about"] section')?.scrollTop,windowY:scrollY})`,
  );
  throw new Error(`Public navigation did not restore ${label}: ${JSON.stringify(state)}`);
}

export async function checkPublicScrollHistory(browser, baseUrl, ready) {
  await browser.navigate(new URL('/home', baseUrl).href);
  await ready(browser);
  const home = await browser.evaluate(`(() => {
    const el=document.querySelector('.lp-scroll');
    el.scrollTo({top:Math.min(2500,el.scrollHeight-el.clientHeight),behavior:'instant'});
    return el.scrollTop;
  })()`);
  await delay(150);
  const clicked = await browser.evaluate(`(() => {
    const link=document.querySelector('.lp-scroll a[href="/about#mission"]');
    link?.click();return Boolean(link);
  })()`);
  if (!clicked) throw new Error('The public About link is missing');
  await waitFor(
    browser,
    `location.pathname==='/about' && Boolean(document.querySelector('[data-surface="about"] section'))`,
    'About page',
  );
  await ready(browser);
  const about = await browser.evaluate(`(() => {
    const el=document.querySelector('[data-surface="about"] section');
    el.scrollTo({top:Math.min(750,el.scrollHeight-el.clientHeight),behavior:'instant'});
    return el.scrollTop;
  })()`);
  await delay(150);
  await browser.evaluate('history.back()');
  await waitFor(
    browser,
    `location.pathname==='/home' && Math.abs((document.querySelector('.lp-scroll')?.scrollTop ?? -1)-${home})<=2`,
    'Home offset',
  );
  await browser.evaluate('history.forward()');
  await waitFor(
    browser,
    `location.pathname==='/about' && Math.abs((document.querySelector('[data-surface="about"] section')?.scrollTop ?? -1)-${about})<=2`,
    'About offset',
  );
  await delay(1000);
  if (
    !(await browser.evaluate(
      `Math.abs((document.querySelector('[data-surface="about"] section')?.scrollTop ?? -1)-${about})<=2`,
    ))
  )
    throw new Error('Forward restoration drifted after layout settled');
  await browser.navigate(new URL('/home', baseUrl).href);
  await ready(browser);
  if (await browser.evaluate(`document.querySelector('.lp-scroll').scrollTop>2`))
    throw new Error('Fresh document navigation retained an old offset');
  const beforeHash = await browser.evaluate(`(() => {
    const el=document.querySelector('.lp-scroll');
    el.scrollTo({top:Math.min(6603,el.scrollHeight-el.clientHeight),behavior:'instant'});
    return el.scrollTop;
  })()`);
  await delay(150);
  await browser.evaluate(`location.hash='journey'`);
  await waitFor(
    browser,
    `Math.abs(document.getElementById('journey').getBoundingClientRect().top-document.querySelector('.lp-scroll').getBoundingClientRect().top)<100`,
    'Journey anchor',
  );
  await browser.evaluate('history.back()');
  await waitFor(
    browser,
    `Math.abs(document.querySelector('.lp-scroll').scrollTop-${beforeHash})<=2`,
    'pre-hash offset',
  );
  if (
    await browser.evaluate(
      `Math.abs(scrollY)>1||Math.abs(document.getElementById('root').getBoundingClientRect().top)>1`,
    )
  )
    throw new Error('Public navigation displaced the outer document');
  return {
    home,
    about,
    beforeHash,
    checks: ['back', 'forward', 'forward-stable', 'fresh-document', 'hash', 'back-from-hash'],
  };
}
