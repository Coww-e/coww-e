// Jaye navigation, Studio (search), Profile, Learn and Policies & Support.
// It only reads the archive: entries, rendering and playback stay with the page's own script.
(()=>{
 const me=window.JAYE_PROFILE||{name:'Jaye',links:[]};
 const byId=id=>document.getElementById(id);
 // Own copy of the escaper: the navigation must still open if the archive script failed before defining its own.
 const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const calm=matchMedia('(prefers-reduced-motion:reduce)');
 const icon=body=>'<svg class="jn-icon" viewBox="0 0 24 24" aria-hidden="true">'+body+'</svg>';
 // One line-icon set: same grid, same stroke, round joins.
 const ICONS={
  feed:icon('<path d="M3.500 10.500L12 3.500l8.500 7V20.500h-5.800v-6.200H9.300v6.200H3.500z"/>'),
  studio:icon('<circle cx="10.800" cy="10.800" r="7.300"/><path d="M16.200 16.200l4.800 4.800"/>'),
  profile:icon('<circle cx="12" cy="7.200" r="4.200"/><path d="M4.200 20.800c0-3.900 3.500-6.300 7.800-6.300s7.800 2.400 7.800 6.300z"/>'),
  learn:icon('<path d="M12 6.800C10.200 5.200 7.600 4.500 3 4.500v14c4.600 0 7.200.7 9 2.300 1.800-1.600 4.400-2.300 9-2.300v-14c-4.600 0-7.200.7-9 2.300zM12 6.800v14"/>'),
  support:icon('<circle cx="12" cy="12" r="9"/><path d="M9.300 9.400a2.750 2.750 0 0 1 5.4.7c0 1.900-2.7 2.200-2.7 4"/><circle class="dot" cx="12" cy="17.200" r="1"/>'),
  agent:icon('<path d="M4 5.5h16v11H9l-5 3v-14z"/><path d="M8 9.5h8M8 13h5"/>'),
  chess:icon('<path d="M8.300 17.500c0-3.100 1.6-4.700 3.700-6.2-1.5.5-2.9 1.5-4.4 1.700-1.5.2-2.8-.8-2.7-2.1.1-1.1 1.3-1.8 2.300-2.9 1-1.2 2.1-2.7 3.800-3.5l.3-2 2.300 1.900c3.5.8 5.600 3.800 5.600 7.700 0 2.2-.7 3.800-1.2 5.400M6.500 17.500h12v3.3h-12z"/><circle class="dot" cx="11" cy="8.200" r="1"/>'),
  signin:icon('<path d="M8.200 8V5.600a1.100 1.100 0 0 1 1.100-1.100h10.100a1.100 1.100 0 0 1 1.100 1.100v12.800a1.100 1.100 0 0 1-1.100 1.100H9.300a1.100 1.100 0 0 1-1.100-1.100V16M2.500 12h8.200M7.700 8.800l3.200 3.200-3.200 3.200"/><path class="dot" d="M13.400 2.600l7.900 2.300v14.700l-7.900-2.500z"/>'),
  back:icon('<path d="M20 12H4.500M10.800 5.700L4.500 12l6.300 6.300"/>'),
  close:icon('<path d="M5.500 5.500l13 13M18.500 5.500l-13 13"/>'),
  menu:'<svg class="jn-menu-icon" viewBox="0 0 22 16" aria-hidden="true"><path d="M1 4.500h20M1 11.500h20"/></svg>',
  out:icon('<path d="M7 17L17 7M8.500 7H17v8.500"/>')
 };
 const mark='<span class="brand-mark" aria-hidden="true"><i></i><b></b></span>';
 const copyright='© 2026 Cvechz. All rights reserved.';

 /* ---------- Frame: the navigation panel, the profile popup and three pages ---------- */
 const links=(me.links||[]).filter(link=>/^https:\/\//.test(link.url||'')),main=links[0];
 const away=url=>'href="'+safe(url)+'" target="_blank" rel="noopener noreferrer"';
 const NAV=[['feed','Feed'],['studio','Studio'],['profile','Profile'],['learn','Learn'],['chess','Chess'],['agent','Agent']];
 const navRow=([key,label])=>'<li><button type="button" class="jn-row" data-go="'+key+'">'+ICONS[key]+'<span class="jn-label">'+label+'</span></button></li>';
 const dialog=(id,className,label,body)=>{const el=document.createElement('dialog');el.id=id;el.className='jn-dialog '+className;el.setAttribute('aria-label',label);el.innerHTML=body;document.body.append(el);return el};
 const menu=dialog('jayeMenu','jn-menu','Navigation',
  '<div class="jn-panel" tabindex="-1" autofocus><div class="jn-top"><video class="jn-header-video" src="https://vobfgcrkmsjbqkzhfdsu.supabase.co/storage/v1/object/public/archive-media/site-assets/cowone-menu-video.mp4" muted loop playsinline preload="none" tabindex="-1" aria-hidden="true"></video><div class="jn-brand jn-wordmark" aria-label="NavOne"><img class="jn-wordmark-image" src="assets/navone-wordmark.webp" alt="NavOne" width="900" height="187"></div><button type="button" class="jn-x" data-close aria-label="Close navigation">'+ICONS.close+'</button></div>'+
  '<nav aria-label="Jaye"><ul class="jn-primary">'+NAV.map(navRow).join('')+'<li><a class="jn-row" data-go="signin" href="signin.html">'+ICONS.signin+'<span class="jn-label">Sign In</span></a></li></ul><ul class="jn-secondary">'+navRow(['support','Policies &amp; Support'])+'</ul></nav>'+
  '</div>');

 // Only what has been filled in is shown, so the card never looks half finished.
 const row=(label,value)=>value?'<div class="jp-row"><dt>'+safe(label)+'</dt><dd>'+safe(value)+'</dd></div>':'';
 const buttons=links.map(link=>'<a class="jp-link" '+away(link.url)+'><span>'+safe(link.label)+'</span>'+ICONS.out+'</a>').join('');
 const profile=dialog('jayeProfile','jn-profile','Profile',
  '<div class="jp-card"><button type="button" class="jn-x" data-close aria-label="Close profile">'+ICONS.close+'</button>'+
  '<span class="jp-avatar" aria-hidden="true">'+safe((me.name||'J').trim().charAt(0).toUpperCase())+'</span><h2>'+safe(me.name||'Jaye')+'</h2>'+
  (main?.handle?'<p class="jp-handle-line">'+safe(main.handle)+'</p>':'')+
  '<p class="jp-bio">'+safe(me.bio||'Creator of Jaye')+'</p>'+
  '<dl class="jp-facts">'+row('Language',me.language)+row('Status',me.status)+(me.extras||[]).map(x=>x&&x.label?row(x.label,x.value):'').join('')+'</dl>'+
  '<div class="jp-links">'+buttons+'</div></div>');

 const page=(id,where,title,body)=>{
  const el=document.createElement('section');el.id=id;el.className='jv';el.hidden=true;el.setAttribute('role','dialog');el.setAttribute('aria-labelledby',id+'Title');el.tabIndex=-1;
  el.innerHTML='<div class="jv-bar"><button type="button" class="jv-btn" data-close aria-label="Back">'+ICONS.back+'</button><span class="jv-where" aria-hidden="true">'+where+'</span><button type="button" class="jv-btn" data-menu aria-label="Open navigation">'+ICONS.menu+'</button></div><div class="jv-body"><h1 class="jv-title'+(title?'':' is-hidden')+'" id="'+id+'Title">'+(title||where)+'</h1>'+body+'<p class="jv-foot">'+copyright+'</p></div>';
  document.body.append(el);return el;
 };

 const studio=page('jayeStudio','Studio','',
  '<div class="js-field">'+ICONS.studio+'<input type="search" id="studioInput" placeholder="Search the archive" aria-label="Search the archive" autocomplete="off" enterkeyhint="search"><button type="button" id="studioClear" aria-label="Clear search" hidden>'+ICONS.close+'</button></div>'+
  '<div class="js-kinds" role="group" aria-label="Show">'+[['all','All'],['image','Images'],['music','Music'],['note','Notes']].map(([k,l],i)=>'<button type="button" data-kind="'+k+'" aria-pressed="'+(i===0)+'">'+l+'</button>').join('')+'</div>'+
  '<div class="js-tags" id="studioTags" aria-label="Tags"></div><div id="studioResults" aria-live="polite"></div>');

 const chess=page('jayeChess','Chess','Chess','<div id="navoneChessRoot" class="nc-root" aria-live="polite"></div>');

 const lesson=(number,title,deck,content)=>'<section class="jl'+(title==='Access'?' jl-access':'')+'"><div class="jl-heading"><span class="jl-number">'+number+'</span><div class="jl-heading-copy"><h2>'+title+'</h2><p class="jl-deck">'+deck+'</p></div></div><div class="jl-content">'+content+'</div></section>';
 const feature=(title,text,demo)=>'<div class="jl-feature"><div class="jl-feature-copy"><h3>'+title+'</h3><p>'+text+'</p></div>'+(demo?'<div class="jl-demo-wrap"><p class="jl-demo-heading">'+demo.heading+'</p>'+demo.content+'</div>':'')+'</div>';
 const learn=page('jayeLearn','Learn','A little guide to NavOne.',
  '<div class="jl-intro"><p>NavOne is a personal archive of images, music, and notes — a small space for things worth keeping.</p><p>Browse the collection, find something specific in Studio, or try the small interactions built into the archive. This guide introduces the essentials; the demonstrations let you explore them at your own pace.</p></div>'+
  lesson('01','Feed','Your starting point.','<p>Feed brings the archive together. Choose Images, Music, Notes or All to browse by type. Entries are arranged from newest to oldest, with captions, dates and labels shown when they are available.</p>')+
  lesson('02','Studio','Find something specific.','<p>Use Studio to search the archive by title, artist name, note text or tag. The available type filters help narrow the results. Select a result to find the corresponding entry in the archive.</p>')+
  lesson('03','Explore the details','Small interactions, made to feel natural.',
   feature('Images','Press and hold any image for two full seconds. A small progress line follows your hold; once complete, that image stays sharp while the other images soften. Lift your finger too early and the focus action is cancelled. Tap anywhere outside the image group to return all images to their normal state. Pinch with two fingers to zoom in, and drag to look around while zoomed. Some pictures also carry a share button that turns them into a card you can send.',{heading:'Image focus demonstration',content:'<div class="jl-hold" id="holdDemo"><div class="jl-tiles">'+[1,2,3].map(n=>'<button type="button" class="jl-tile t'+n+'" aria-pressed="false" aria-label="Demo picture '+n+'. Hold for 2 seconds"><span class="jl-fill"></span></button>').join('')+'</div><p class="jl-say" role="status">Hold a picture.</p></div>'})+
   feature('Music','Open a music entry and choose Play; Spotify entries, marked with a small Spotify label, play in Spotify’s own player. The player keeps the track title visible while showing elapsed time and playback progress. Use its controls to pause or resume, move through the track, adjust mute, or close the player. When a track finishes, the next available track can continue automatically. Supported phones may also show playback controls on the lock screen.',{heading:'Music player demonstration',content:'<div class="jl-music" id="musicDemo"><button type="button" class="jl-orb" aria-label="Play the silent demo" aria-pressed="false"></button><span><b>Demo track</b><small>Silent preview</small></span><output>0:00</output></div>'})+
   feature('Notes','A note card shows a short preview of the writing. Select the card to open the full note in its own viewer; close the viewer to return to the Feed. The full view includes the title and note text, with word count, tags and date shown when those details are available.',{heading:'Note expansion demonstration',content:'<button type="button" class="jl-note" id="noteDemo" aria-expanded="false"><b>A demo note</b><span class="jl-short">The first lines show on the card…</span><span class="jl-long" hidden>The first lines show on the card, and the rest opens in a reading view.</span><small>Read note</small></button>'}))+
  lesson('04','Moving between sections','Choose a category or move through the collection.',
   '<p>Use the category labels to switch directly between Images, Music, Notes and All. On a touch screen, swipe horizontally across the demonstration area to move one section at a time; the active label updates with it. You can also select a label directly. The same swipe works on the Feed itself; the box below lets you try it first.</p>'+
   '<div class="jl-demo-wrap"><p class="jl-demo-heading">Section navigation demonstration</p><div class="jl-demo" id="swipeDemo"><div class="jl-tabs" role="group" aria-label="Demo sections">'+['Images','Music','Notes','All'].map((n,i)=>'<button type="button" aria-pressed="'+(i===0)+'">'+n+'</button>').join('')+'</div><div class="jl-pad" aria-live="polite"><strong>Images</strong><span>Swipe here</span></div></div></div>')+
  lesson('05','Getting around','The header is your quiet control strip.','<div class="jl-feature"><div class="jl-feature-copy"><h3>The header</h3><p>The NavOne mark returns you to the top of the archive. Search opens the quick search for entries, while the menu reveals Feed, Studio, Profile and Learn, alongside Sign In and Policies &amp; Support. On smaller screens, the menu takes the place of the About control.</p></div><div class="jl-demo-wrap"><p class="jl-demo-heading">Header detail</p><div class="jl-header-art" aria-label="Illustration of the NavOne header"><span class="jl-header-mark"><i></i><b></b></span><span class="jl-header-word"><strong>NavOne</strong><small>COLLECTED MEMORIES</small></span><span class="jl-header-spacer"></span><span class="jl-header-search" aria-hidden="true"></span><span class="jl-header-menu" aria-hidden="true"><i></i><i></i></span></div></div></div><p>Use the back arrow or your phone’s Back control to close the current view and return to the previous one.</p>')+
  lesson('06','Install the app','Keep NavOne on your home screen.','<p>NavOne can be installed like an app. It then opens from its own icon, without the browser’s address bar.</p>'+
   feature('Android, in Chrome','<strong>Install</strong> gives you the app. <strong>Create shortcut</strong> only makes a bookmark that opens inside Chrome, so do not choose it.</p><ol class="jl-steps"><li>Open NavOne in Chrome.</li><li>Tap ⋮ at the top right.</li><li>Choose <strong>Add to Home screen</strong> (some phones show <strong>Install app</strong>).</li><li>Choose <strong>Install</strong>.</li><li>Wait a moment, then open NavOne from its new icon.</li></ol><p>',null)+
   feature('iPhone, in Safari','Tap the Share button, choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.',null)+
   feature('If it still looks like a browser','Remove the old icon from your home screen, open NavOne in Chrome, refresh the page and install it again. A link opened inside another app should be opened in Chrome first. The installed app still needs an internet connection.',null))+
  lesson('07','Profile','A personal identity, shaped by NavOne.','<p>Choose Profile from the menu to open the compact profile card. NavOne can update its details at any time using Edit; visitors see only the information that has been added.</p>'+feature('Identity','Set a display name, add an optional profile picture and write a short bio. A gender symbol can appear beside the name when selected; it can also be hidden.',null)+feature('Room','When the profile card shows <strong>Visit in room</strong>, it opens a full-screen page of its own. Use Back to return.',null)+feature('Language &amp; links','Choose a language or enter another one. Add up to five social links from the supported platforms; only links added by NavOne appear on the public profile.',null)+feature('Profile photo as header mark','NavOne can switch on “Use profile photo as logo”. When enabled, the photo appears inside the existing square in the header. Switch it off to restore the original NavOne mark. This setting is optional and can be changed later.',{heading:'Profile identity preview',content:'<div class="jl-profile-art"><div class="jl-profile-art-head"><span class="jl-profile-art-avatar">C</span><div><strong>Display name <em>♂</em></strong><small>ENGLISH</small></div></div><p>A short introduction, written by NavOne.</p><div class="jl-profile-art-links"><i></i><i></i><i></i></div><div class="jl-profile-art-rule"></div><small class="jl-profile-art-foot">OPTIONAL DETAILS · NAVONE CONTROLLED</small></div>'})+ '<p class="jl-profile-note">The profile also includes a live Archive Index, built from the published entries already loaded for the Feed. It shows the total entry count, separate Image / Music / Note counts, a collection fingerprint bar with the visual, text and sound percentages, the latest addition with its type and date, and the first-entry and last-updated dates. The overview refreshes when the Feed archive list updates; it does not create a second copy of the archive or require extra profile fields. Profile details remain separate from archive entries.</p>')+
  lesson('08','Guided help','Explore with a little guidance when you need it.','<div class="jl-guide-grid"><article class="jl-guide-card jl-guide-pixe"><span class="jl-guide-kicker">ON-PAGE GUIDE</span><h3>Pixe</h3><p>A quiet visual guide for exploring the archive. Tap the character to open quick help and follow simple pointers around the page.</p><p class="jl-guide-note">Pixe stays out of the way when a full-screen view is open.</p></article><article class="jl-guide-card jl-guide-merve"><span class="jl-guide-kicker">AI ASSISTANT</span><h3>Merve</h3><p>Ask about NavOne, archive features or a problem you are trying to solve. Merve can explain how things work, but does not make changes to your archive.</p><button type="button" class="jl-guide-action" data-go="agent">Ask Merve <span aria-hidden="true">↗</span></button></article></div>')+
  lesson('09','Access','How archive permissions work.','<h3>Access &amp; Permissions</h3><p>Archive management and personalisation features are available only to accounts specifically authorised by NavOne.</p><p>To request access, sign in using the account you wish to have authorised. Visit <strong>Policies &amp; Support</strong> and submit an access request using the same account. This allows NavOne to identify it and review your request.</p><p>Once approved, you will receive your own personal archive link. This link gives you access to your designated archive space, which you can use and share as needed.</p><p>With access enabled, you can manage your archive and personalise its appearance. This includes making changes to details such as the archive heading, displayed name and other available profile elements, as well as adding, editing, publishing and removing your own entries.</p><p>Permissions are linked to the account approved by NavOne. Signing in alone does not grant management access, and sharing your archive link does not automatically authorise another account to make changes.</p><h3>Account Security</h3><p>Your password, one-time sign-in codes and recovery credentials are never required when requesting access. NavOne only needs to identify the account you used to sign in. Never share your password, one-time sign-in codes or recovery credentials. Keep your sign-in details private and use your personal archive link responsibly.</p>')+
  lesson('10','Managing the archive','NavOne controls stay out of the way until needed.','<p>Only an approved NavOne account sees the management controls. The <strong>Manage</strong> button is beside <strong>+ Add</strong> in the Feed toolbar. It is off by default, so Edit and Delete stay hidden while visitors browse. Turn on Manage to reveal the Edit and Delete controls on entries; choose Done to hide them again. This applies across Images, Music and Notes. Use + Add to create a new entry. Edit opens the entry editor, where you can update its content and optional details; Delete starts the separate removal confirmation. Signing in alone does not grant NavOne permissions.</p>')+  lesson('11','Policies &amp; Support','A clear route for questions and reports.','<p>Use Policies &amp; Support for technical issues, questions about an entry, feedback, access requests, permission enquiries or copyright concerns. Identify the relevant page or entry and explain the issue clearly so it can be reviewed.</p><button type="button" class="jl-legal-action" data-go="support">Open Policies &amp; Support</button>')+

  '<section class="jl-ending"><h2>That’s all you need to know.</h2><p class="jl-ending-line">The rest is yours to discover.</p><p>Take your time. Explore what catches your attention, return to what you like, and let the archive unfold naturally.</p><p class="jl-signature">NavOne — a personal archive.</p></section>');
 const faq=(q,a)=>'<details><summary>'+q+'</summary><p>'+a+'</p></details>';
 const support=page('jayeSupport','Policies &amp; Support','',
   '<section class="jq-faq"><div class="jq-faq-head"><span class="jq-panel-index">QUICK HELP</span><h2 class="jv-label">Quick answers</h2><p class="jq-faq-lead">Answers to common questions.</p></div>'+
  faq('How do I view an image on its own?','Press and hold an image briefly to focus it. Tap outside the image to return to the archive.')+
  faq('Why is a track silent?','Playback begins when you press Play. Check your device volume and make sure the player is not muted.')+
  faq('Something will not load.','Check your connection and refresh the page. If it keeps happening, include the entry title and what went wrong when contacting NavOne.')+
  faq('Can I submit something to the archive?','The archive is curated by NavOne. Use the Contact section to ask about a contribution.')+
  faq('Can I reuse content from the archive?','Please request permission from the relevant rights holder before reusing original content, visuals, or code.')+
  '</section>');

 // Agent: one framed panel. The orb and the ring around the panel are the only decoration; the rest is plain text on dark.
 const SPARK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/></svg>';   // a plain asterisk
 const AGENT_PROMPTS=[['About NavOne','How does NavOne work?'],['Archive access','I need help with my Archive access.'],['Troubleshoot a problem','Help me troubleshoot a page that will not load.'],['Contact NavOne','How can I contact NavOne?']];
 const agent=page('jayeAgent','Merve','',
  '<section class="ja-chat" aria-label="Agent chat">'+
  '<div class="ja-stage">'+
  '<div class="ja-welcome" id="agentWelcome"><span class="ja-orb" aria-hidden="true">'+SPARK+'</span><p class="ja-hello" id="agentHello">Hello!</p><h2 class="ja-ask">How can I help?</h2>'+
  '<div class="ja-chips" id="agentSuggestions">'+AGENT_PROMPTS.map(([label,text])=>'<button type="button" data-agent-prompt="'+safe(text)+'">'+safe(label)+icon('<path d="M5 12h13M13 6.500l5.500 5.500-5.500 5.500"/>')+'</button>').join('')+'</div></div>'+
  '<div class="ja-log" id="agentChat" role="log" aria-live="polite" aria-relevant="additions"></div></div>'+
  '<form class="ja-compose" id="agentForm"><label class="ja-sr" for="agentInput">Your question</label><textarea id="agentInput" rows="1" maxlength="2000" placeholder="Ask anything…" enterkeyhint="send" required></textarea>'+
  '<div class="ja-foot"><span>Temporary chat · nothing is saved</span><button type="submit" class="ja-send" id="agentSend" aria-label="Send message" disabled>'+icon('<path d="M12 19V5M6 11l6-6 6 6"/>')+'</button></div></form>'+
  '</section>');
 // The page bar is the only header: Back, the agent's name, New conversation, Menu (no logo).
 agent.querySelector('[data-menu]').insertAdjacentHTML('beforebegin','<button type="button" class="jv-btn ja-new" id="agentReset" aria-label="Start a new conversation" title="New conversation">'+icon('<path d="M12 5v14M5 12h14"/>')+'</button>');

 const legal=page('jayeLegal','Legal &amp; Policies','Legal &amp; Policies',
  '<div class="jlegal-intro"><p class="jlegal-kicker">NAVONE / SITE INFORMATION</p><p>This page explains the terms for using NavOne, how the archive is currently operated, and how its original material may be used.</p><p class="jlegal-updated">EFFECTIVE 4 DECEMBER 2026 · LAST REVIEWED 4 DECEMBER 2026</p></div>'+
  '<nav class="jlegal-index" aria-label="Legal sections"><a href="#jlegal-privacy">01 Privacy</a><a href="#jlegal-terms">02 Terms</a><a href="#jlegal-rights">03 Copyright</a><a href="#jlegal-license">04 License</a><a href="#jlegal-contact">05 Contact</a></nav>'+
  '<section class="jlegal-section" id="jlegal-privacy"><h2>Privacy Policy</h2>'+
   '<h3>1. Purpose and application</h3><p>This Privacy Policy explains how NavOne approaches information that may be provided, generated or made available when a person visits, browses, or communicates through the website. NavOne respects the privacy of its visitors and seeks to handle personal information with care, discretion and for legitimate purposes connected with operating and maintaining the archive.</p><p>By using the website, you acknowledge that information may be handled as described in this Policy. If you do not agree with these practices, please discontinue use of the relevant features and refrain from providing personal information through the website.</p>'+
   '<h3>2. Information that may be involved</h3><p>Depending on how you use NavOne, information may include details you choose to provide when making an enquiry, such as a name, reply address, message or information needed to understand your request. Ordinary technical information associated with visiting a website may also be processed, such as browser and device characteristics, general usage events, network information and diagnostic data.</p><p>Information that is deliberately made visible in a public profile, archive entry, comment or other published area should be regarded as public. Please do not submit private correspondence, confidential records, passwords, financial details, authentication codes or information about another person unless you have a lawful basis and clear authority to do so.</p>'+
   '<h3>3. Use of information</h3><p>Information may be used where reasonably necessary to present and maintain the archive, respond to enquiries, review access requests, protect the integrity of the website, address misuse, resolve technical issues, and comply with applicable legal obligations. NavOne does not intend to use information supplied through a support enquiry for unrelated purposes.</p>'+
   '<h3>4. Public material and disclosure</h3><p>Content intentionally published as part of the archive may be viewed by other visitors and may be copied, saved, linked to or otherwise handled by persons outside NavOne. Publication should not be treated as confidential communication. NavOne cannot control independent copies, screenshots, browser caches, search indexing or subsequent use by third parties once material has become publicly accessible.</p><p>Personal information is not intentionally made public merely because a visitor contacts NavOne. Information may nevertheless be disclosed where the visitor asks for it, where disclosure is necessary to provide a requested service, where it is reasonably required to protect the website or others, or where disclosure is required or permitted by law.</p>'+
   '<h3>5. Third-party services</h3><p>Some website functions may rely on independent service providers or external resources. Those providers may process limited information in accordance with their own terms, privacy notices and settings. NavOne does not control the privacy practices of independent providers and cannot make representations on their behalf. Visitors should review the relevant provider notices where they wish to understand those providers’ practices.</p>'+
   '<h3>6. Storage, retention and security</h3><p>Information is retained only for as long as it is reasonably required for the purpose for which it was collected, for legitimate operational needs, or to meet applicable legal requirements. Actual retention may vary according to the nature of the information and the circumstances in which it was received. NavOne takes reasonable steps intended to protect information against unauthorised access, alteration, loss or disclosure; however, no website, transmission method or electronic storage system can be guaranteed completely secure.</p>'+
   '<h3>7. Your choices and requests</h3><p>You may choose not to provide optional information and may browse public areas without submitting an enquiry. Where applicable law grants rights to request access to, correction of, or deletion of personal information, you may raise a request through the contact details in the Contact section. NavOne may need sufficient information to understand and verify a request before acting on it, and certain information may need to be retained where the law or legitimate operational requirements permit or require this.</p>'+
   '<h3>8. Children and responsible use</h3><p>NavOne is not intended to invite children to submit sensitive personal information. Visitors should not provide personal information about another person without appropriate authority. If you believe personal information has been submitted or published inappropriately, please contact NavOne with the relevant page or details so the concern can be reviewed.</p>'+
   '<h3>9. Contact and changes to this Policy</h3><p>Questions or privacy-related requests may be sent through the contact details provided in the Contact section of this page. This Policy may be revised when the website, its features or applicable requirements change. The version displayed on this page will be the version intended to apply from its stated review date. Continued use of NavOne after a revision constitutes acknowledgement of the updated notice to the extent permitted by law.</p></section>'+
  '<section class="jlegal-section" id="jlegal-terms"><h2>Terms of Use</h2>'+
   '<h3>Agreement, scope and permitted access</h3><p>By accessing or using NavOne, you agree to use the website in accordance with these Terms and applicable law. If you do not agree, discontinue use of the website. These Terms apply to visitors and signed-in users; additional restrictions may apply to approved archive managers. You may browse publicly available material for lawful, personal viewing. No ownership interest or broader licence is transferred merely because content is displayed or can be accessed through the website.</p><p>Management functions are restricted to accounts expressly approved by NavOne. Signing in alone does not confer authority to add, edit, publish, reorganise or remove entries. An approval may be limited, suspended or withdrawn where access is no longer authorised or where the security or integrity of the archive requires action.</p>'+
   '<h3>Rules of conduct and prohibited activity</h3><p>You must not attempt to access restricted areas, accounts, records or storage; bypass authentication or authorisation controls; probe, scan or interfere with the website or its infrastructure; introduce malicious code; disrupt another visitor’s use; or use the service for unlawful, deceptive, abusive or infringing purposes. You must not misrepresent your identity or authority, misuse another person’s account, or attempt to obtain credentials or private information.</p><p>Automated scraping, bulk downloading, systematic extraction, mirroring, republication or commercial exploitation of the collection is not permitted without prior written permission from the relevant rights holder. This clause does not restrict activity that applicable law expressly permits and that cannot lawfully be excluded.</p>'+
   '<h3>Availability, maintenance and changes</h3><p>The website and archive are provided on an “as available” basis. Features, content, access permissions and technical arrangements may be modified, suspended or discontinued, with or without advance notice where circumstances reasonably require. Entries may be corrected, moved, restricted or removed. NavOne does not guarantee uninterrupted operation, permanent preservation of any entry, error-free performance, or compatibility with every device, browser, network or assistive technology.</p>'+
   '<h3>Third-party services</h3><p>Sign-in, hosting, storage, analytics and externally loaded resources may depend on third-party providers. Their services are subject to their own terms. NavOne does not control their independent services or policies.</p>'+
   '<h3>Disclaimers and limits</h3><p>To the maximum extent permitted by applicable law, the website is provided without warranties or guarantees that are not expressly required by law. NavOne does not warrant that content will always be accurate, complete, available, current, secure or suitable for a particular purpose. Visitors are responsible for their own use of the website and for verifying information before relying on it.</p><p>To the maximum extent permitted by applicable law, NavOne will not be liable for indirect, incidental, special, consequential or punitive loss, loss of data, loss of opportunity, or interruption arising from use of or inability to use the website. Nothing in these Terms excludes or limits liability that cannot lawfully be excluded or limited. You remain responsible for complying with applicable law and respecting the rights of others. No right is granted except as expressly stated in the Content &amp; Copyright or Code &amp; Software License sections.</p></section>'+
  '<section class="jlegal-section" id="jlegal-rights"><h2>Content &amp; Copyright</h2>'+
   '<p>Unless a page or item says otherwise, original NavOne branding, interface design, written material, visual compositions and original code are reserved to the relevant creator or rights holder. © 2026 Cvechz. All rights reserved.</p>'+
   '<p>Some entries may contain music, images, names or other material owned by third parties. Displaying an item in the archive does not mean NavOne owns it or grants visitors permission to reuse it. Rights in third-party material remain with their respective owners.</p>'+
   '<h3>Permission, attribution and reuse</h3><p>Do not copy, reproduce, adapt, translate, distribute, publicly display, communicate, sell, license or incorporate original archive material, branding or interface elements into another product or project without prior permission from the relevant rights holder, except to the extent an applicable law or express licence permits the activity. Permission must be obtained from the person or entity that actually owns or controls the relevant rights; contacting NavOne does not guarantee that NavOne can license third-party material.</p><p>A request should identify the exact item, the rights being requested, the intended audience, distribution method, territory, duration and whether the use is commercial. Credit or attribution alone does not replace permission where permission is required.</p>'+
   '<h3>Notices of alleged infringement</h3><p>If you believe that material displayed through NavOne infringes a copyright or other right you own or are authorised to enforce, send a notice to the contact address below. Identify the protected work, provide the exact page or media URL, describe the material complained of, explain your ownership or authority, and provide a reliable method of contact. Include any supporting information reasonably necessary to assess the notice. Do not submit false, misleading or knowingly incomplete claims.</p><p>NavOne may request clarification, temporarily restrict access, remove material or take another proportionate step while a notice is reviewed. Submission of a notice does not guarantee removal, a particular outcome or a response within a fixed period. NavOne may consider counter-information and applicable legal requirements before taking further action.</p></section>'+
  '<section class="jlegal-section" id="jlegal-license"><h2>Code &amp; Software Licence</h2>'+
   '<p class="jlegal-lead">The use of NavOne original software and materials is governed by its proprietary licence. The complete agreement, including its scope, conditions and restrictions, is set out in the document below. Please read the full licence before reusing any covered material.</p>'+
   '<a class="jlegal-pdf-link" href="assets/legal/NavOne-Code-and-Software-Licence.pdf" type="application/pdf" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3h7v7"/><path d="M10 14L21 3"/><path d="M19 13v7a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h7"/></svg>Read the full licence (PDF)</a>'+
   '<p class="jlegal-note">NAVONE CODE &amp; SOFTWARE LICENCE · © 2026 CVECHZ</p></section>'+
  '<section class="jlegal-section" id="jlegal-contact"><h2>Support &amp; Contact</h2>'+
   '<p>For access requests, technical issues, privacy questions, permission requests or copyright concerns, contact NavOne using the address below.</p>'+
   '<a class="jlegal-contact-link" href="mailto:Telekinesisk8@gmail.com">Telekinesisk8@gmail.com</a>'+
   '<p class="jlegal-note">Please include enough context to identify the relevant page or entry. Do not include passwords, one-time codes or unnecessary sensitive personal information.</p></section>'+
  '<p class="jlegal-disclaimer">This page provides general information about using NavOne and is not legal advice. It does not limit any right or remedy that applicable law does not permit to be excluded or restricted.</p>');
 const legalBody=legal.querySelector('.jv-body');legalBody.querySelector('.jv-title')?.remove();legalBody.querySelector('.jv-foot')?.remove();legalBody.querySelector('.jlegal-intro')?.remove();legalBody.querySelector('.jlegal-index')?.remove();const supportBody=support.querySelector('.jv-body');const quickHelp=supportBody.querySelector('.jq-faq');quickHelp?.remove();supportBody.insertAdjacentHTML('beforeend',legalBody.innerHTML);if(quickHelp)supportBody.append(quickHelp);support.querySelector('.jv-title')?.remove();support.querySelector('.jv-foot')?.remove();legal.remove();support.removeAttribute('aria-labelledby');support.setAttribute('aria-label','Policies & Support');

 /* ---------- Room: the full-screen page behind "Visit in room" on the profile card ---------- */
 const room=page('jayeRoom','Room','',
  '<div class="jr"><article class="jr-page" id="roomPage" aria-live="polite"></article>'+
  '<span class="jr-count" id="roomCount" aria-live="polite" hidden></span>'+
  '<nav class="jr-nav" id="roomNav" aria-label="Room pages" hidden><button type="button" id="roomPrev" aria-label="Previous page">'+ICONS.back+'</button><button type="button" id="roomNext" aria-label="Next page">'+icon('<path d="M5 12h14M13 6l6 6-6 6"/>')+'</button></nav></div>');
 // The Back button on the Room page is the owner's signature. It still goes back; if the picture is missing the arrow comes back.
 // The picture (about 7 KB) is fetched once the page has settled, not during load, and no later than the first time the Room opens.
 const loadSign=(()=>{
  const back=room.querySelector('[data-close]'),sign=new Image();let started=false;
  sign.className='jr-sign';sign.alt='';sign.decoding='async';
  sign.addEventListener('error',()=>{back.classList.remove('has-sign');back.innerHTML=ICONS.back});
  back.classList.add('has-sign');back.replaceChildren(sign);
  return()=>{if(started)return;started=true;sign.src='/assets/room/signature.png'};
 })();
 if(document.readyState==='complete')setTimeout(loadSign,1500);else addEventListener('load',()=>setTimeout(loadSign,1500),{once:true});
 const roomPage=byId('roomPage'),roomCount=byId('roomCount'),roomNav=byId('roomNav'),roomPrev=byId('roomPrev'),roomNext=byId('roomNext');
 let roomItems=[],roomAt=0;
 // Only https (or this site's own) addresses are used for media; anything else is dropped.
 const roomUrl=value=>{const text=String(value||'').trim();if(!text)return '';try{const u=new URL(text,location.href);return u.protocol==='https:'||u.origin===location.origin?u.href:''}catch{return ''}};
 const roomText=(value,max)=>String(value??'').replace(/\r\n?/g,'\n').trim().slice(0,max);
 function roomPages(){
  const source=window.JAYE_ROOM||me.room||{};
  return (Array.isArray(source.pages)?source.pages:[]).slice(0,60).map(item=>item&&typeof item==='object'?{
   title:roomText(item.title,120),caption:roomText(item.caption,240),text:roomText(item.text,4000),image:roomUrl(item.image),video:item.image?'':roomUrl(item.video)
  }:null).filter(item=>item&&(item.title||item.caption||item.text||item.image||item.video));
 }
 function drawRoom(at){
  roomPage.querySelectorAll('video').forEach(video=>{video.pause();video.removeAttribute('src');video.load()});
  roomItems=roomPages();
  roomAt=Math.max(0,Math.min(roomItems.length-1,at||0));
  const item=roomItems[roomAt];
  if(!item){
   roomPage.innerHTML='<p class="jr-empty">Nothing is in the room yet.</p>';
   roomCount.hidden=true;roomNav.hidden=true;return;
  }
  roomPage.innerHTML=
   (item.title?'<h2 class="jr-title">'+safe(item.title)+'</h2>':'')+
   (item.image?'<div class="jr-media"><img src="'+safe(item.image)+'" alt="'+safe(item.title)+'" decoding="async"></div>':item.video?'<div class="jr-media"><video src="'+safe(item.video)+'" controls playsinline preload="metadata"></video></div>':'')+
   (item.caption?'<p class="jr-caption">'+safe(item.caption)+'</p>':'')+
   (item.text?'<div class="jr-text">'+item.text.split(/\n{2,}/).map(part=>'<p>'+safe(part.trim())+'</p>').join('')+'</div>':'');
  roomCount.textContent=(roomAt+1)+'/'+roomItems.length;
  roomCount.hidden=roomItems.length<2;roomNav.hidden=roomItems.length<2;
  roomPrev.disabled=roomAt===0;roomNext.disabled=roomAt===roomItems.length-1;
  room.scrollTop=0;
 }
 const roomStep=by=>{const at=roomAt+by;if(!roomItems.length||at<0||at>=roomItems.length)return false;drawRoom(at);return true};
 roomPrev.addEventListener('click',()=>roomStep(-1));
 roomNext.addEventListener('click',()=>roomStep(1));
 let roomFrom=null;
 room.addEventListener('touchstart',ev=>{const t=ev.touches[0];roomFrom=ev.touches.length===1?{x:t.clientX,y:t.clientY}:null},{passive:true});
 room.addEventListener('touchend',ev=>{
  if(!roomFrom)return;const t=ev.changedTouches[0],dx=t.clientX-roomFrom.x,dy=t.clientY-roomFrom.y;roomFrom=null;
  if(Math.abs(dx)>56&&Math.abs(dx)>Math.abs(dy)*1.6)roomStep(dx<0?1:-1);
 },{passive:true});
 document.addEventListener('keydown',ev=>{
  const target=ev.target;
  if(room.hidden||ev.defaultPrevented||ev.altKey||ev.ctrlKey||ev.metaKey||target?.isContentEditable||target?.closest?.('video,input,textarea,select,button,a[href],[role="button"],[contenteditable="true"]'))return;
  if(ev.key==='ArrowRight'&&roomStep(1))ev.preventDefault();
  else if(ev.key==='ArrowLeft'&&roomStep(-1))ev.preventDefault();
 });

 /* ---------- Opening and closing, tied to the phone's back button ---------- */
 const dialogs={menu,profile},pages={studio,learn,support,agent,room,chess};
 // Chess costs visitors nothing until they open it: its style and code are fetched then.
 let chessAsked=false;
 function loadChess(){
  if(chessAsked)return;chessAsked=true;
  const add=(rel,href,cors)=>{const l=document.createElement('link');l.rel=rel;l.href=href;if(cors)l.crossOrigin='';document.head.append(l);return l};
  add('preconnect','https://vobfgcrkmsjbqkzhfdsu.supabase.co',true);add('preconnect','https://cdn.jsdelivr.net',true);
  const failed=()=>{chessAsked=false;const root=document.getElementById('navoneChessRoot');if(root&&!root.dataset.ready)root.textContent='Chess could not load. Check your connection and open it again.'};
  const style=add('stylesheet','assets/chess/chess.css');
  style.onerror=failed;
  style.onload=()=>import('./chess/chess.js').catch(failed);
 }
 const known=name=>name in dialogs||name in pages;
 // The wordmark is set in the 700 weight, which nothing on the page uses until the drawer opens. Fetch it shortly after load so the letters do not reflow on the first open.
 setTimeout(()=>{if(document.fonts&&document.fonts.load)document.fonts.load('700 38px "Jaye Sans"','Cowcos').catch(()=>{})},1000);
 const menuButton=byId('menuBtn');
 // Register the main navigation control before optional wordmark setup.
 if(menuButton)menuButton.addEventListener('click',()=>go('menu'));
 let stack=[],whenBack=null,returnTo=null;
 const leaving=new Map();
 function cleanupLearnDemo(){
  stopHold();
  if(ticking){clearInterval(ticking);ticking=null}
  if(music&&orb){music.classList.remove('is-playing');orb.setAttribute('aria-pressed','false');orb.setAttribute('aria-label','Play the silent demo')}
  if(hold){hold.classList.remove('has-focus');hold.querySelectorAll('.jl-tile').forEach(tile=>tile.setAttribute('aria-pressed','false'))}
  swipeFrom=null;
 }
 // Moving from one full screen to another slides like an app: the browser keeps a picture of the old one until
 // the new one is drawn, so nothing flashes blank in between. The menu keeps its own sliding drawer.
 const screenOf=names=>names[names.length-1]||'feed';
 let swapping=false,started=false;
 function show(next,returning){
  const before=stack;stack=next.filter(known);
  const from=screenOf(before),to=screenOf(stack);
  if(!started||!document.startViewTransition||calm.matches||document.hidden||from===to||from==='menu'||to==='menu'){paint(before,returning);return Promise.resolve()}
  const root=document.documentElement.classList;
  root.toggle('jv-back',Boolean(returning)||to==='feed');
  // The music player and Plana stay where they are, unless the profile (which covers them) is one side.
  root.toggle('jv-hold',from!=='profile'&&to!=='profile');
  const slide=document.startViewTransition(()=>{
   swapping=true;
   try{paint(before,returning)}finally{swapping=false}
   // The new screen arrives complete: its own entrance would fade it in from nothing a second time.
   document.getAnimations().forEach(animation=>{if(['jv-in','jp-in','about-shade'].includes(animation.animationName))animation.finish()});
  });
  // A transition cut short by the next one is not an error.
  slide.ready.catch(()=>{});slide.finished.catch(()=>{});
  return slide.updateCallbackDone;
 }
 function paint(before,returning){
  // Coming Back to the menu from a section, it is simply there again: its opening animation belongs to the menu button.
  if(!menu.open&&stack.includes('menu'))menu.classList.toggle('is-returning',Boolean(returning&&before.length));
  // A panel is shown unless a page was opened on top of it; Back then brings it back.
  const shown=name=>{const at=stack.lastIndexOf(name);return at>-1&&!stack.slice(at+1).some(x=>x in pages)};
  const fresh=[];                       // just shown: scrolled to the top once, after every change above has been made
  const headerVideo=menu.querySelector(".jn-header-video");
  if(headerVideo){if(shown("menu")&&!calm.matches){const playback=headerVideo.play();if(playback&&typeof playback.catch==="function")playback.catch(()=>headerVideo.classList.add("is-unavailable"));}else{headerVideo.pause();}}
  Object.entries(dialogs).forEach(([name,el])=>{
   if(shown(name)){
    clearTimeout(leaving.get(el));leaving.delete(el);el.classList.remove('is-leaving');el.style.translate='';
    if(!el.open){el.showModal();fresh.push(el)}
   }else if(el.open&&!leaving.has(el)){
    const done=()=>{leaving.delete(el);el.classList.remove('is-leaving');el.style.translate='';if(el.open)el.close()};
    // A page opening underneath must not wait, or the panel would cover it.
    if(calm.matches||swapping){done();return}
    el.classList.add('is-leaving');leaving.set(el,setTimeout(done,240));
   }
  });
  const top=[...stack].reverse().find(name=>name in pages);
  if(top!=='agent'){stopAgentViewport();resetAgent()}else if(!agentChat.children.length)agentHello.textContent=agentGreeting();
  // Chess takes the whole screen like the Agent chat does: Plana stays out of both.
  document.documentElement.classList.toggle('jv-agent',top==='agent'||top==='chess');
  if(top==='chess')loadChess();
  if(top!=='learn')cleanupLearnDemo();
  if(top!=='room')roomPage.querySelectorAll('video').forEach(video=>video.pause());
  Object.entries(pages).forEach(([name,el])=>{
   const open=name===top;
   if(open&&el.hidden){el.hidden=false;fresh.push(el);if(name==='studio')drawStudio();if(name==='learn')fillDemo();if(name==='room'){loadSign();drawRoom(0)}}
   else if(!open)el.hidden=true;
  });
  // Measure only after Agent is visible; viewport listeners exist only during its session.
  if(top==='agent'){startAgentViewport();fitAgent()}
  document.documentElement.classList.toggle('jv-lock',Boolean(top));
  document.querySelector('.shell').inert=Boolean(top);
  menuButton.setAttribute('aria-expanded',shown('menu'));
  const here=top||'feed';
  menu.querySelectorAll('[data-go]').forEach(button=>button.toggleAttribute('aria-current',button.dataset.go===here));
  // Reading or setting a scroll position lays the page out: done last, it happens once instead of again after each change.
  fresh.forEach(el=>{el.scrollTop=0});
  const last=stack[stack.length-1];
  if(last in pages&&before[before.length-1]!==last){
   // The keyboard opens by itself only where there is a real one.
   const target=last==='studio'&&matchMedia('(pointer:fine)').matches?byId('studioInput'):pages[last];
   target.focus({preventScroll:true});
  }
  if(!stack.length&&before.length){(returnTo?.isConnected?returnTo:menuButton).focus({preventScroll:true});returnTo=null}
 }
 const address=names=>names.length?'#'+names[names.length-1]:location.pathname+location.search;
 // "over" keeps what is open underneath, so Back returns to it.
 function go(name,over){
  if(!stack.length)returnTo=document.activeElement;
  const next=over?[...stack.filter(x=>x!==name),name]:[name];
  const pushed=history.state?.pushed||0;
  if(!stack.length||over)history.pushState({jaye:next,pushed:pushed+1},'',address(next));
  else history.replaceState({jaye:next,pushed},'',address(next));
  show(next);
 }
 // The browser answers history.back() a moment later. A second press before that would go back twice and leave the site.
 let backing=0;
 function back(){
  if(!stack.length||backing)return;
  if(history.state?.pushed){backing=setTimeout(()=>{backing=0},1000);history.back();return}
  const next=stack.slice(0,-1);
  history.replaceState(next.length?{jaye:next,pushed:0}:null,'',address(next));show(next,true);
 }
 // Close everything, then carry on with what was asked.
 function home(then){
  const finish=()=>{history.replaceState(null,'',location.pathname+location.search);const drawn=show([]);if(then)drawn.then(()=>setTimeout(then,90))};
  const pushed=history.state?.pushed||0;
  if(pushed){const waiting=whenBack;whenBack=finish;if(!waiting)history.go(-pushed)}else finish();
 }
 addEventListener('popstate',()=>{
  clearTimeout(backing);backing=0;
  if(whenBack){const next=whenBack;whenBack=null;next();return}
  show(history.state?.jaye||[],true);
 });
 Object.entries(dialogs).forEach(([name,el])=>{
  el.addEventListener('cancel',ev=>{ev.preventDefault();back()});
  // Some phones close a dialog themselves on Back; the record follows.
  el.addEventListener('close',()=>{if(!el.open&&stack[stack.length-1]===name)back()});
  el.addEventListener('click',ev=>{if(ev.target===el)back()});
 });
 [menu,profile,studio,learn,support,agent,room,chess].forEach(el=>el.addEventListener('click',ev=>{
  if(ev.target.closest('[data-close]'))back();
  else if(ev.target.closest('[data-menu]'))go('menu',true);
  else if(el!==menu){const destination=ev.target.closest('[data-go]')?.dataset.go;if(destination&&destination in pages)go(destination,el===profile);}
 }));

// Agent conversation exists only in memory while this page is open.
 const agentChat=byId('agentChat'),agentForm=byId('agentForm'),agentInput=byId('agentInput'),agentSend=byId('agentSend'),agentWelcome=byId('agentWelcome'),agentHello=byId('agentHello');
 let agentBusy=false,agentRequest=null,agentHistory=[];
 const agentGreeting=()=>{const user=window.Clerk&&window.Clerk.user,name=user?String(user.firstName||user.username||'').trim():'';return name?'Hello, '+name+'!':'Hello!'};
 const agentSync=()=>{agentInput.style.height='auto';agentInput.style.height=!agent.hidden&&agentInput.value?Math.min(agentInput.scrollHeight,120)+'px':'';agentSend.disabled=agentBusy||!agentInput.value.trim()};
 // Merve never types an address or a link to reach Jay: "[contact]" in a reply becomes this card.
 const CONTACT_MARK=/\s*\[contact\]/gi,CONTACT_RAW=/(?:mailto:)?telekinesisk8@gmail\.com|(?:https?:\/\/)?(?:www\.)?instagram\.com\/cvechz\/?/gi;
 const contactCard=()=>{
  const box=document.createElement('div');box.className='ja-contact';
  box.innerHTML='<a href="mailto:Telekinesisk8@gmail.com">'+icon('<path d="M3 6h18v12H3z"/><path d="M3 7l9 7 9-7"/>')+'<span><b>Gmail</b><small>Telekinesisk8@gmail.com</small></span></a>'+
   '<a href="https://www.instagram.com/cvechz/" target="_blank" rel="noopener noreferrer">'+icon('<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.500"/><path d="M16.500 7.500v.1"/>')+'<span><b>Instagram</b><small>@cvechz</small></span></a>';
  return box;
 };
 const agentReply=(card,reply)=>{
  const text=String(reply),wanted=text.search(CONTACT_MARK)>=0||text.search(CONTACT_RAW)>=0;
  text.replace(CONTACT_MARK,'').replace(CONTACT_RAW,'the card below').split(/\n{2,}/).forEach(part=>{if(part.trim()){const p=document.createElement('p');p.textContent=part.trim();card.append(p)}});
  if(wanted)card.append(contactCard());
 };
 const agentMessage=(role,value,state)=>{
  const item=document.createElement('div');item.className='ja-msg '+(role==='user'?'is-user':'is-agent')+(state?' is-'+state:'');
  const make=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el};
  if(role==='user')item.append(make('p','',value));
  else if(state==='error'){const card=make('div','ja-card');card.insertAdjacentHTML('afterbegin',icon('<circle cx="12" cy="12" r="9"/><path d="M12 7.500v5M12 16.300v.2"/>'));card.append(make('p','',value));item.append(card)}
  else{
   const orb=make('span','ja-orb ja-orb-xs');orb.setAttribute('aria-hidden','true');orb.innerHTML='<img src="/assets/merve-avatar.jpg" alt="" aria-hidden="true">';
   const card=make('div','ja-card');
   if(state==='pending'){const line=make('p','ja-thinking','Thinking');line.insertAdjacentHTML('beforeend','<span class="ja-dots" aria-hidden="true"><i></i><i></i><i></i></span>');card.append(line)}
   else{card.append(make('span','ja-who','Merve'));agentReply(card,value)}
   item.append(orb,card);
  }
  agentChat.append(item);
  // Keep the visible transcript bounded, including repeated error messages.
  while(agentChat.children.length>15)agentChat.firstElementChild?.remove();
  agentChat.scrollTop=agentChat.scrollHeight;return item;
 };
 function resetAgent(){
  if(agentRequest)agentRequest.abort();
  agentRequest=null;agentBusy=false;agentHistory=[];agentChat.replaceChildren();agentWelcome.hidden=false;agentInput.value='';agentHello.textContent=agentGreeting();agentSync();
 }
 async function sendAgentMessage(value){
  const question=String(value||'').trim();if(!question||agentBusy)return;
  agentBusy=true;agentWelcome.hidden=true;agentMessage('user',question);agentInput.value='';agentSync();
  const pending=agentMessage('agent','','pending'),request=agentRequest=new AbortController();
  // a connection that goes quiet must not leave the chat waiting for ever
  const patience=setTimeout(()=>request.abort(new DOMException('The Agent is taking too long to respond. Please try again.','TimeoutError')),90000);
  const history=agentHistory.slice(-8);
  let streamed='',liveText=null,completed=false;
  const showStream=piece=>{
   if(!piece)return;
   streamed+=piece;
   if(!liveText){
    const card=pending.querySelector('.ja-card');
    card.replaceChildren();
    const who=document.createElement('span');who.className='ja-who';who.textContent='Merve';
    liveText=document.createElement('p');liveText.style.whiteSpace='pre-wrap';
    card.append(who,liveText);
   }
   liveText.textContent=streamed.replace(CONTACT_MARK,'').replace(/\s*\[[a-z]*$/i,'');   // the marker never shows, even half arrived
   agentChat.scrollTop=agentChat.scrollHeight;
  };
  const finishReply=reply=>{
   const card=pending.querySelector('.ja-card');
   card.replaceChildren();
   const who=document.createElement('span');who.className='ja-who';who.textContent='Merve';card.append(who);
   agentReply(card,reply);
   pending.classList.remove('is-pending');
   agentChat.scrollTop=agentChat.scrollHeight;
  };
  const errorText=code=>code==='timeout'?'The Agent is taking too long to respond. Please try again.':code==='rate'?'The free AI service is temporarily rate-limited. Please try again later.':'Agent could not respond. Please try again.';
  try{
   const response=await fetch('/api/agent',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:question,history}),signal:request.signal});
   if(!response.ok){
    const status=response.status;
    throw new Error(status===404?'Agent service is not connected yet.':status===503?'Agent is not configured yet. Please try again later.':status===429?'The Agent has reached its temporary message limit. Please try again later.':status===504?'The Agent is taking too long to respond. Please try again.':'Agent could not respond. Please try again.');
   }
   if(!response.body||!response.body.getReader)throw new Error('Streaming is not available. Please try again.');
   const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='',finalReply='';
   const consume=block=>{
    let event='message',data='';
    for(const line of block.split(/\r?\n/)){
     if(line.startsWith('event:'))event=line.slice(6).trim();
     else if(line.startsWith('data:'))data+=line.slice(5).trim();
    }
    if(!data)return;
    let payload;try{payload=JSON.parse(data)}catch(_){return}
    if(event==='token')showStream(payload.text);
    else if(event==='done'){finalReply=typeof payload.reply==='string'?payload.reply:streamed;completed=true}
    else if(event==='error')throw new Error(errorText(payload.error));
   };
   while(true){
    const part=await reader.read();if(part.done)break;
    buffer+=decoder.decode(part.value,{stream:true});
    const blocks=buffer.split(/\r?\n\r?\n/);buffer=blocks.pop()||'';
    for(const block of blocks)consume(block);
   }
   buffer+=decoder.decode();
   if(buffer.trim())consume(buffer);
   if(!completed)throw new Error('The response ended before Merve finished. Please try again.');
   if(!finalReply.trim())throw new Error('Agent returned an empty response. Please try again.');
   finishReply(finalReply.trim());
   agentHistory.push({role:'user',content:question},{role:'assistant',content:finalReply.trim()});if(agentHistory.length>8)agentHistory.splice(0,agentHistory.length-8);
  }catch(error){
   if(error.name!=='AbortError'){
    if(streamed){const p=document.createElement('p');p.className='ja-stream-error';p.textContent=error.message||'Agent is temporarily unavailable.';pending.querySelector('.ja-card')?.append(p);pending.classList.remove('is-pending')}
    else{pending.remove();agentMessage('agent',error.message||'Agent is temporarily unavailable.','error')}
   }else pending.remove();
  }finally{clearTimeout(patience);if(agentRequest===request){agentBusy=false;agentRequest=null;agentSync()}}
 }
 agentInput.addEventListener('input',agentSync);
 agentInput.addEventListener('keydown',ev=>{if(ev.key==='Enter'&&!ev.shiftKey&&!ev.isComposing&&matchMedia('(pointer: fine)').matches){ev.preventDefault();agentForm.requestSubmit()}});
 agentForm.addEventListener('submit',ev=>{ev.preventDefault();sendAgentMessage(agentInput.value)});
 byId('agentSuggestions').addEventListener('click',ev=>{const button=ev.target.closest('[data-agent-prompt]');if(button)sendAgentMessage(button.dataset.agentPrompt)});
 byId('agentReset').addEventListener('click',()=>{resetAgent();agentInput.focus({preventScroll:true})});
 // On a phone the keyboard covers the lower part of the page: follow the visible viewport only while Agent is open.
 const agentViewport=window.visualViewport;
 let agentViewportActive=false;
 function fitAgent(){
  if(agent.hidden||!agentViewport)return;
  const was=agent.clientHeight;
  agent.style.setProperty('--ja-top',Math.round(agentViewport.offsetTop)+'px');
  agent.style.setProperty('--ja-vh',Math.round(agentViewport.height)+'px');
  agent.classList.toggle('is-short',agentViewport.height<640);
  agent.classList.toggle('is-keyboard',innerHeight-agentViewport.height>150);   // the keyboard covers the mini-player: no room to keep for it
  if(agent.clientHeight<was&&agentChat.children.length)agentChat.scrollTop=agentChat.scrollHeight;
 }
 function startAgentViewport(){
  if(!agentViewport||agentViewportActive)return;
  agentViewport.addEventListener('resize',fitAgent);
  agentViewport.addEventListener('scroll',fitAgent);
  agentViewportActive=true;
 }
 function stopAgentViewport(){
  if(agentViewport&&agentViewportActive){
   agentViewport.removeEventListener('resize',fitAgent);
   agentViewport.removeEventListener('scroll',fitAgent);
  }
  agentViewportActive=false;
  agent.style.removeProperty('--ja-top');
  agent.style.removeProperty('--ja-vh');
  agent.classList.remove('is-short');
 }
 agentHello.textContent=agentGreeting();

 menu.addEventListener('click',ev=>{
  const target=ev.target.closest('[data-go]')?.dataset.go;
  if(!target)return;
  if(target==='feed'){home(openFeed);return}
  if(target==='profile'){go('profile',true);return}
  // Sign In is a real link; let the browser navigate directly without revealing the archive first.
  // A page opened from the drawer sits on top of it, so Back returns to the drawer.
  if(target in pages)go(target,true);
 });
 // The drawer follows a finger back the way it came; past a quarter, or with a quick flick, it closes.
 let drag=null;
 menu.addEventListener('touchstart',ev=>{const t=ev.touches[0];drag=ev.touches.length===1?{x:t.clientX,y:t.clientY,dx:0,on:false,from:ev.timeStamp}:null},{passive:true});
 menu.addEventListener('touchmove',ev=>{
  if(!drag)return;
  const dx=ev.touches[0].clientX-drag.x,dy=ev.touches[0].clientY-drag.y;
  if(!drag.on){
   if(Math.abs(dy)>10&&Math.abs(dy)>=Math.abs(dx)){drag=null;return}
   if(dx>-10)return;
   drag.on=true;menu.classList.add('is-dragging');
  }
  drag.dx=Math.min(0,dx);menu.style.translate=drag.dx+'px 0';
 },{passive:true});
 const release=ev=>{
  if(!drag?.on){drag=null;return}
  const away=drag.dx<-menu.offsetWidth*.25||(drag.dx<-32&&ev.timeStamp-drag.from<260);
  drag=null;menu.classList.remove('is-dragging');
  if(away&&ev.type==='touchend')back();else menu.style.translate='';
 };
 menu.addEventListener('touchend',release);menu.addEventListener('touchcancel',release);
 document.addEventListener('keydown',ev=>{
  if(ev.key!=='Escape'||ev.defaultPrevented||document.querySelector('dialog[open]'))return;
  if(stack.length){ev.preventDefault();back()}
 });
 function selectTab(name){
  const tab=document.querySelector('.tab[data-filter="'+name+'"]');
  if(!tab||filter===name)return;
  clearTimeout(filterTransitionTimer);$('grid').classList.remove('is-filter-transitioning');
  setActiveTab(tab);filter=name;revealed.clear();render();
 }
 // The home page as a visitor first finds it.
 function openFeed(){
  clearImageFocus();
  if(byId('search').value){byId('search').value='';render()}
  setSearch(false);selectTab('images');
  scrollTo({top:0,behavior:calm.matches?'auto':'smooth'});
 }

 /* ---------- Studio ---------- */
 let studioKind='all',studioShown='';
 const input=byId('studioInput'),results=byId('studioResults');
 const haystack=e=>[e.title,e.artist_name,e.body,(e.tags||[]).join(' ')].join(' ').toLowerCase();
 function drawStudio(){
  const q=input.value.trim().toLowerCase();
  byId('studioClear').hidden=!input.value;
  const counts=new Map();entries.forEach(e=>(e.tags||[]).forEach(tag=>counts.set(tag,(counts.get(tag)||0)+1)));
  const tags=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([tag])=>tag);
  const tagHtml=tags.map(tag=>'<button type="button" data-tag="'+safe(tag)+'" aria-pressed="'+(q===tag.toLowerCase())+'">'+safe(tag)+'</button>').join('');
  if(byId('studioTags').innerHTML!==tagHtml)byId('studioTags').innerHTML=tagHtml;
  const found=entries.filter(e=>(studioKind==='all'||e.kind===studioKind)&&haystack(e).includes(q));
  const of=kind=>found.filter(e=>e.kind===kind);
  const group=(name,list,body)=>list.length?'<section class="js-group"><h2 class="jv-label">'+name+'</h2>'+body(list)+'</section>':'';
  const html=
   group('Images',of('image'),list=>'<div class="js-images">'+list.map(e=>'<button type="button" class="js-image" data-show="'+safe(e.id)+'" aria-label="Show '+safe(e.title||'image')+' in the archive"><img loading="lazy" draggable="false" src="'+safe(imageUrl(e.image_path))+'" alt=""></button>').join('')+'</div>')+
   group('Music',of('music'),list=>'<div class="js-list">'+list.map(e=>'<button type="button" class="js-track" data-track="'+safe(e.id)+'" aria-pressed="false"><span class="js-play" aria-hidden="true"></span><span class="js-text"><b>'+safe(e.title||'Untitled track')+'</b>'+(e.artist_name?'<small>'+safe(e.artist_name)+'</small>':'')+'</span></button>').join('')+'</div>')+
   group('Notes',of('note'),list=>'<div class="js-list">'+list.map(e=>'<button type="button" class="js-note" data-note="'+safe(e.id)+'"><b>'+safe(e.title||'Untitled note')+'</b><span>'+safe((e.body||'').slice(0,160))+'</span></button>').join('')+'</div>');
  const empty=!entriesLoaded?'The archive has not loaded. Check your connection and refresh.':q?'Nothing matches “'+safe(input.value.trim())+'”. Try a title, an artist or a tag.':'Nothing here yet.';
  const next=html||'<p class="js-empty">'+empty+'</p>';
  if(next!==studioShown){studioShown=next;results.innerHTML=next}
  markTracks();
 }
 function markTracks(){
  const state=playbackState(),playing=state==='playing'||state==='loading';
  results.querySelectorAll('[data-track]').forEach(button=>button.setAttribute('aria-pressed',String(playing&&persistentAudio.dataset.entryId===button.dataset.track)));
 }
 ['play','playing','pause','ended','emptied','error'].forEach(name=>persistentAudio.addEventListener(name,()=>{if(!studio.hidden)markTracks()}));
 // Redraw if the archive finishes loading or changes while Studio is open.
 new MutationObserver(()=>{if(!studio.hidden)drawStudio();if(!learn.hidden)fillDemo()}).observe(byId('grid'),{childList:true});
 new MutationObserver(()=>{if(!studio.hidden)drawStudio()}).observe(byId('count'),{childList:true,characterData:true,subtree:true});
 input.addEventListener('input',drawStudio);
 input.addEventListener('keydown',ev=>{if(ev.key==='Enter')input.blur()});
 byId('studioClear').addEventListener('click',()=>{input.value='';drawStudio();input.focus()});
 studio.addEventListener('click',ev=>{
  const kind=ev.target.closest('[data-kind]'),tag=ev.target.closest('[data-tag]');
  if(kind){studioKind=kind.dataset.kind;studio.querySelectorAll('[data-kind]').forEach(b=>b.setAttribute('aria-pressed',String(b===kind)));drawStudio();return}
  if(tag){input.value=input.value.trim().toLowerCase()===tag.dataset.tag.toLowerCase()?'':tag.dataset.tag;drawStudio();return}
  const find=id=>entries.find(e=>e.id===id);
  const track=ev.target.closest('[data-track]');
  if(track){const entry=find(track.dataset.track);if(entry)toggleAudio(entry);return}
  const note=ev.target.closest('[data-note]');
  if(note){const entry=find(note.dataset.note);if(entry)openEntryViewer(entry);return}
  const picture=ev.target.closest('[data-show]');
  if(picture){const id=picture.dataset.show;home(()=>findInArchive(id))}
 });
 // Takes the visitor to the picture where it sits in the archive. No separate viewer.
 function findInArchive(id){
  clearImageFocus();
  if(byId('search').value){byId('search').value='';render()}
  setSearch(false);selectTab('images');
  const item=[...document.querySelectorAll('#grid .item')].find(el=>el.dataset.entryId===id);
  if(!item)return;
  item.scrollIntoView({block:'center',behavior:calm.matches?'auto':'smooth'});
  item.classList.add('is-found');setTimeout(()=>item.classList.remove('is-found'),2600);
 }

 /* ---------- Learn demonstrations ---------- */
 const hold=byId('holdDemo'),say=hold?.querySelector('.jl-say');
 // The demo borrows the three newest pictures; plain tiles stand in until the archive has them.
 function fillDemo(){
  if(!hold)return;
  const pictures=entries.filter(e=>e.kind==='image').slice(0,3);
  hold.querySelectorAll('.jl-tile').forEach((tile,i)=>{
   const source=pictures[i]?imageUrl(pictures[i].image_path):'';
   let picture=tile.querySelector('img');
   if(!source){picture?.remove();return}
   if(!picture){picture=document.createElement('img');picture.alt='';picture.draggable=false;tile.prepend(picture)}
   if(picture.getAttribute('src')!==source)picture.src=source;
  });
 }
 let holdTimer=null,held=null;
 const stopHold=(early)=>{
  if(!held)return;
  clearTimeout(holdTimer);held.classList.remove('is-holding');held=null;
  if(early===true&&say)say.textContent='Released early, so nothing changed.';
 };
 const focusTile=tile=>{
  if(!hold||!say)return;
  hold.classList.toggle('has-focus',Boolean(tile));
  hold.querySelectorAll('.jl-tile').forEach(t=>t.setAttribute('aria-pressed',String(t===tile)));
  say.textContent=tile?'Focused. Tap outside the pictures to clear.':'Hold a picture.';
 };
 if(hold)hold.addEventListener('pointerdown',ev=>{
  const tile=ev.target.closest('.jl-tile');
  if(!tile||ev.button!==0)return;
  stopHold();held=tile;tile.classList.add('is-holding');say.textContent='Keep holding…';
  holdTimer=setTimeout(()=>{const target=held;stopHold();focusTile(target)},2000);
 });
 if(hold)['pointerup','pointercancel','pointerleave'].forEach(name=>hold.querySelectorAll('.jl-tile').forEach(tile=>tile.addEventListener(name,()=>{if(held===tile)stopHold(true)})));
 hold?.addEventListener('contextmenu',ev=>ev.preventDefault());
 hold?.addEventListener('keydown',ev=>{const tile=ev.target.closest('.jl-tile');if(tile&&(ev.key==='Enter'||ev.key===' ')){ev.preventDefault();focusTile(tile)}});
 learn.addEventListener('click',ev=>{if(!ev.target.closest('.jl-tile'))focusTile(null)});
 const music=byId('musicDemo'),orb=music?.querySelector('button'),time=music?.querySelector('output');
 let seconds=0,ticking=null;
 orb?.addEventListener('click',()=>{
  const on=!ticking;
  if(on)ticking=setInterval(()=>{seconds++;time.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')},1000);
  else{clearInterval(ticking);ticking=null}
  music.classList.toggle('is-playing',on);orb.setAttribute('aria-pressed',String(on));orb.setAttribute('aria-label',(on?'Pause':'Play')+' the silent demo');
 });
 byId('noteDemo')?.addEventListener('click',ev=>{
  const note=ev.currentTarget,open=note.getAttribute('aria-expanded')!=='true';
  note.setAttribute('aria-expanded',String(open));
  note.querySelector('.jl-short').hidden=open;note.querySelector('.jl-long').hidden=!open;note.querySelector('small').textContent=open?'Close note':'Read note';
 });
 const swipeBox=byId('swipeDemo'),tabs=[...(swipeBox?.querySelectorAll('.jl-tabs button')||[])],pad=swipeBox?.querySelector('.jl-pad');
 let section=0,swipeFrom=null;
 const pick=wanted=>{
  const next=Math.max(0,Math.min(tabs.length-1,wanted));
  if(next===section)return;
  const by=Math.sign(next-section),name=pad.querySelector('strong');
  section=next;name.textContent=tabs[next].textContent;
  tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',String(i===next)));
  if(!calm.matches)name.animate?.([{opacity:0,transform:'translateX('+by*28+'px)'},{opacity:1,transform:'none'}],{duration:320,easing:'cubic-bezier(.2,.8,.2,1)'});
 };
 tabs.forEach((tab,i)=>tab.addEventListener('click',()=>pick(i)));
 pad?.addEventListener('pointerdown',ev=>{swipeFrom=ev.clientX;pad.setPointerCapture?.(ev.pointerId)});
 pad?.addEventListener('pointerup',ev=>{if(swipeFrom===null)return;const dx=ev.clientX-swipeFrom;swipeFrom=null;if(Math.abs(dx)>36)pick(section+(dx<0?1:-1))});
 pad?.addEventListener('pointercancel',()=>{swipeFrom=null});

 document.addEventListener('visibilitychange',()=>{if(document.hidden)cleanupLearnDemo()});
 // A link such as /#learn opens that page directly.
 // A chess invite has no #, only ?chess=…; one set aside for signing in is waiting in this tab.
 let invited=new URLSearchParams(location.search).has('chess');
 try{invited=invited||!!sessionStorage.getItem('navone-chess-invite')}catch(_){}
 const asked=location.hash.slice(1)||(invited?'chess':'');
 const kept=history.state?.jaye;
 if(known(asked)&&!(kept&&kept[kept.length-1]===asked)){
  const first=asked==='profile'?['menu','profile']:[asked];
  history.replaceState({jaye:first,pushed:0},'',address(first));show(first);
 }else if(kept)show(kept);
 // Crossfades are for moving around, not for the first screen.
 started=true;
})();
