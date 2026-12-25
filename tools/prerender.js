/* Build helper: renders every content block and page once, with the site's own builders,
   and leaves the result (base64 JSON) in #out for tools/build.sh to paste into the HTML files. */
(async () => {
  const I = window.__INV, S = I.SITE;
  const get = (f) => fetch('content/' + f + '.json', { cache: 'no-store' }).then(r => r.json());
  const [set, proj, serv, faq, blog] = await Promise.all(['settings', 'projects', 'services', 'faq', 'blog'].map(get));
  const items = proj.items, posts = blog.posts.slice().sort((a, b) => (b.featured - a.featured) || String(b.date).localeCompare(String(a.date)));
  const B = {}, block = (k, html) => { B[k] = { v: I.hash(html), html }; };
  block('home-film', items.filter(p => p.video).sort((a, b) => (b.video_portrait ? 1 : 0) - (a.video_portrait ? 1 : 0)).map(I.filmCard).join(''));
  const f = items.filter(p => p.featured); block('home-cases', (f.length ? f : items).slice(0, 3).map(I.caseRow).join(''));
  block('project-grid', items.map(I.projectCard).join(''));
  block('home-services', serv.items.map((s, i) => I.capCard(s, i, true)).join('')); B['services-detail'] = B['home-services'];
  block('faq', faq.items.map(I.faqItem).join(''));
  block('stats', set.stats.map(I.statBlock).join(''));
  block('home-insights', posts.slice(0, 3).map(I.postCard).join(''));
  block('blog-featured', I.postFeatured(posts[0]));
  block('blog-grid', posts.slice(1).map(I.postCard).join(''));

  const abs = (u) => /^https?:/.test(u) ? u : S + u;
  const org = { '@id': S + '#org' };
  const crumbs = (...t) => ({ '@type': 'BreadcrumbList', itemListElement: t.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: S + url })) });
  const LD = {}, ld = (k, ...g) => { LD[k] = JSON.stringify({ '@context': 'https://schema.org', '@graph': g }); };
  const company = set.company;
  const orgFull = {
    '@type': 'Organization', '@id': S + '#org', name: 'INVENTRA', alternateName: [company, 'INVENTRA Design & Automation'], url: S,
    logo: { '@type': 'ImageObject', url: abs(set.logo), width: 360, height: 360 }, image: S + 'assets/img/og/home.jpg', email: set.email, telephone: set.phone_href,
    slogan: 'Automating today for a healthier tomorrow', description: 'Engineering team in Peshawar, Pakistan, building special-purpose machines, PLC automation, AI visual inspection and medical devices.',
    address: { '@type': 'PostalAddress', addressLocality: 'Peshawar', addressRegion: 'Khyber Pakhtunkhwa', addressCountry: 'PK' }, areaServed: ['Pakistan', 'Worldwide'],
    contactPoint: { '@type': 'ContactPoint', contactType: 'sales', telephone: set.phone_href, email: set.email, availableLanguage: ['en', 'ur'] },
    knowsAbout: ['Special-purpose machine design', 'Pharmaceutical packaging automation', 'Syringe packing machines', 'PLC programming', 'Siemens S7-1200', 'Mitsubishi FX3U', 'AI visual inspection', 'Machine retrofit', 'Rehabilitation devices', 'Embedded systems'],
    sameAs: [set.linkedin, set.github, set.x].filter(u => u && u !== '#')
  };
  if (!orgFull.sameAs.length) delete orgFull.sameAs;
  const faqLd = { '@type': 'FAQPage', mainEntity: faq.items.map(q => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: q.a } })) };
  ld('index.html', orgFull, { '@type': 'WebSite', '@id': S + '#site', url: S, name: 'INVENTRA', alternateName: company, publisher: org, inLanguage: 'en' }, faqLd);
  ld('services.html', crumbs(['Home', ''], ['Capabilities', 'services.html']), ...serv.items.map(s => ({ '@type': 'Service', name: s.title, description: s.description, provider: org, areaServed: 'Worldwide' })));
  ld('projects.html', crumbs(['Home', ''], ['Work', 'projects.html']), { '@type': 'ItemList', itemListElement: items.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.title, url: S + I.caseUrl(p) })) });
  ld('about.html', { '@type': 'AboutPage', url: S + 'about.html', name: 'About INVENTRA', about: org }, crumbs(['Home', ''], ['About', 'about.html']));
  ld('contact.html', { '@type': 'ContactPage', url: S + 'contact.html', name: 'Contact INVENTRA', about: org }, crumbs(['Home', ''], ['Contact', 'contact.html']));
  ld('blog.html', { '@type': 'Blog', url: S + 'blog.html', name: 'INVENTRA Insights', publisher: org, blogPost: posts.map(p => ({ '@type': 'BlogPosting', headline: p.title, url: S + I.postUrl(p), datePublished: p.date })) }, crumbs(['Home', ''], ['Insights', 'blog.html']));
  ld('purpose.html', { '@type': 'Article', headline: 'Are machines taking human jobs? The evidence on both sides', description: 'What research says about robots, automation and employment, and why INVENTRA builds machines.', url: S + 'purpose.html', mainEntityOfPage: S + 'purpose.html', image: S + 'assets/img/og/purpose.jpg', datePublished: '2026-12-23', dateModified: window.__TODAY || '2026-12-23', author: { ...org, '@type': 'Organization', name: 'INVENTRA', url: S }, publisher: org, inLanguage: 'en',
    citation: ['https://doi.org/10.1093/ej/ueab009', 'https://doi.org/10.1093/jeea/jvab012', 'https://doi.org/10.1093/qje/qjae008', 'https://doi.org/10.1016/j.labeco.2022.102205', 'https://doi.org/10.1086/705716', 'https://doi.org/10.1177/0018720815602389'] }, crumbs(['Home', ''], ['Purpose', 'purpose.html']));
  ld('inspector-challenge.html', { '@type': ['WebApplication', 'Game'], name: 'Beat the inspection line', url: S + 'inspector-challenge.html', description: 'A 30-second visual inspection game with a new line every day.', applicationCategory: 'GameApplication', operatingSystem: 'Any', isAccessibleForFree: true, publisher: org }, crumbs(['Home', ''], ['Inspection challenge', 'inspector-challenge.html']));

  const OG = { 'syringe-packing-line': 'syringe', 'rehabilitation-device': 'rehab', 'tube-winding-retrofit': 'tube' };
  const iso = (d) => { const [m, s] = String(d || '').split(':').map(Number); return isNaN(s) ? undefined : `PT${m}M${s}S`; };
  const pages = [];
  items.filter(p => p.slug).forEach(p => {
    const html = I.caseHtml(items, p.slug), file = p.slug + '.html', url = S + file, og = OG[p.slug] ? S + `assets/img/og/${OG[p.slug]}.jpg` : abs(p.image), date = p.published || '2026-12-20';
    const g = [{ '@type': 'Article', headline: p.title, description: I.caseDesc(p), url, mainEntityOfPage: url, image: [og, abs(p.image)], datePublished: date, dateModified: window.__TODAY || date, author: { ...org, '@type': 'Organization', name: 'INVENTRA', url: S }, publisher: org, inLanguage: 'en' }];
    if (/\.mp4$/.test(p.video || '')) g.push({ '@type': 'VideoObject', name: p.title, description: `${p.video_caption || p.title}. ${p.description}`, thumbnailUrl: abs(p.video_poster || p.image), contentUrl: abs(p.video), uploadDate: date + 'T09:00:00+05:00', duration: iso(p.video_duration), publisher: org });
    g.push(crumbs(['Home', ''], ['Work', 'projects.html'], [p.title, file])); ld(file, ...g);
    pages.push({ file, slug: p.slug, tpl: 'project.html', host: 'case-study', type: 'article', title: I.caseTitle(p), desc: I.caseDesc(p), og, html, v: I.hash(html), images: [p.image, ...(p.gallery || []).map(x => x.src), ...(p.hmi || []).map(x => x.src)].filter(Boolean).map(abs), video: /\.mp4$/.test(p.video || '') ? { thumb: abs(p.video_poster || p.image), title: p.title, desc: p.description, src: abs(p.video), date } : null });
  });
  posts.forEach(p => {
    const html = I.postHtml(p, posts), file = p.slug + '.html', url = S + file, og = S + 'assets/img/og/insights.jpg';
    ld(file, { '@type': 'BlogPosting', headline: p.title, description: p.excerpt, url, mainEntityOfPage: url, image: og, datePublished: p.date, dateModified: p.updated || p.date, author: { ...org, '@type': 'Organization', name: 'INVENTRA', url: S }, publisher: org, inLanguage: 'en' }, crumbs(['Home', ''], ['Insights', 'blog.html'], [p.title, file]));
    pages.push({ file, slug: p.slug, tpl: 'post.html', host: 'post-article', type: 'article', title: `${p.title} | INVENTRA`, desc: p.excerpt, og, html, v: I.hash(html), date: p.date });
  });
  const feed = posts.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).map(p => ({ title: p.title, link: S + p.slug + '.html', desc: p.excerpt, date: new Date(p.date + 'T04:00:00Z').toUTCString() }));
  const json = JSON.stringify({ blocks: B, ld: LD, pages, feed, company, site: S });
  const bytes = new TextEncoder().encode(json); let bin = ''; bytes.forEach(b => { bin += String.fromCharCode(b); });
  document.getElementById('out').textContent = 'B64:' + btoa(bin) + ':END';
})().catch(e => { document.getElementById('out').textContent = 'ERR ' + e.stack; });
