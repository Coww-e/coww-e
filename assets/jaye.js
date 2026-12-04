// Jaye navigation, Studio (search), Profile, Learn and Policies & Support.
// It only reads the archive: entries, rendering and playback stay with the page's own script.
(()=>{
 const me=window.JAYE_PROFILE||{name:'Jaye',links:[]};
 const byId=id=>document.getElementById(id);
 const calm=matchMedia('(prefers-reduced-motion:reduce)');
 const icon=body=>'<svg class="jn-icon" viewBox="0 0 24 24" aria-hidden="true">'+body+'</svg>';
 // One line-icon set: same grid, same stroke, round joins.
 const ICONS={
  feed:icon('<path d="M3.500 10.500L12 3.500l8.500 7V20.500h-5.800v-6.200H9.300v6.200H3.500z"/>'),
  studio:icon('<circle cx="10.800" cy="10.800" r="7.300"/><path d="M16.200 16.200l4.800 4.800"/>'),
  profile:icon('<circle cx="12" cy="7.200" r="4.200"/><path d="M4.200 20.800c0-3.900 3.500-6.300 7.800-6.300s7.800 2.400 7.800 6.300z"/>'),
  learn:icon('<path d="M12 6.800C10.200 5.200 7.600 4.500 3 4.500v14c4.600 0 7.200.7 9 2.300 1.800-1.600 4.400-2.300 9-2.300v-14c-4.600 0-7.200.7-9 2.300zM12 6.800v14"/>'),
  support:icon('<circle cx="12" cy="12" r="9"/><path d="M9.300 9.400a2.750 2.750 0 0 1 5.4.7c0 1.900-2.7 2.200-2.7 4"/><circle class="dot" cx="12" cy="17.200" r="1"/>'),
  signin:icon('<path d="M13.500 3.800h6.200v16.400h-6.200M3.800 12h11.200M10.800 7.600l4.400 4.400-4.400 4.400"/>'),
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
 const NAV=[['feed','Feed'],['studio','Studio'],['profile','Profile'],['learn','Learn']];
 const navRow=([key,label])=>'<li><button type="button" class="jn-row" data-go="'+key+'">'+ICONS[key]+'<span class="jn-label">'+label+'</span></button></li>';
 const dialog=(id,className,label,body)=>{const el=document.createElement('dialog');el.id=id;el.className='jn-dialog '+className;el.setAttribute('aria-label',label);el.innerHTML=body;document.body.append(el);return el};
 const menu=dialog('jayeMenu','jn-menu','Navigation',
  '<div class="jn-panel" tabindex="-1" autofocus><div class="jn-top"><div class="jn-brand jn-wordmark" aria-label="Cowcos"><span class="jn-wordmark-text" aria-label="Cowcos" data-cowcos="Cowcos"><span class="cowcos-base-text"><span class="cowcos-char" aria-hidden="true">C</span><span class="cowcos-char" aria-hidden="true">o</span><span class="cowcos-char cowcos-w" aria-hidden="true"><svg class="cowcos-w-mark" viewBox="0 0 120 100" focusable="false"><defs><clipPath id="cwClip"><rect x="-10" y="0" width="140" height="100"/></clipPath><mask id="cwCut" maskUnits="userSpaceOnUse" x="-20" y="-30" width="160" height="160"><rect x="-20" y="-30" width="160" height="160" fill="#fff"/><path d="M84 -12L38 112" stroke="#000" stroke-width="7" fill="none"/></mask></defs><g clip-path="url(#cwClip)"><path mask="url(#cwCut)" d="M6 -4L36 104L60 22L84 104L114 -4" fill="none" stroke="currentColor" stroke-width="24" stroke-miterlimit="4"/></g><path d="M84.700 -14L80.300 -2M41.300 103L37.300 114" stroke="currentColor" stroke-width="4" fill="none"/></svg></span><span class="cowcos-char" aria-hidden="true">c</span><span class="cowcos-char" aria-hidden="true">o</span><span class="cowcos-char" aria-hidden="true">s</span></span><span class="cowcos-cut-streak" aria-hidden="true"></span></span></div><button type="button" class="jn-x" data-close aria-label="Close navigation">'+ICONS.close+'</button></div>'+
  '<nav aria-label="Jaye"><ul class="jn-primary">'+NAV.map(navRow).join('')+'<li class="jn-signin-item"><a class="jn-row jn-signin-row" data-go="signin" href="signin.html">'+ICONS.signin+'<span class="jn-label-stack"><span class="jn-label">Sign In</span><span class="jn-sublabel">ARCHIVE ACCESS</span></span></a></li></ul><ul class="jn-secondary">'+navRow(['support','Policies &amp; Support'])+'</ul></nav>'+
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

 const lesson=(number,title,deck,content)=>'<section class="jl'+(number==='07'?' jl-access':'')+'"><div class="jl-heading"><span class="jl-number">'+number+'</span><div class="jl-heading-copy"><h2>'+title+'</h2><p class="jl-deck">'+deck+'</p></div></div><div class="jl-content">'+content+'</div></section>';
 const feature=(title,text,demo)=>'<div class="jl-feature"><div class="jl-feature-copy"><h3>'+title+'</h3><p>'+text+'</p></div>'+(demo?'<div class="jl-demo-wrap"><p class="jl-demo-heading">'+demo.heading+'</p>'+demo.content+'</div>':'')+'</div>';
 const learn=page('jayeLearn','Learn','A little guide to Cowcos.',
  '<div class="jl-intro"><p>Cowcos is a personal archive of images, music, and notes — a small space for things worth keeping.</p><p>Browse the collection, find something specific in Studio, or try the small interactions built into the archive. This guide introduces the essentials; the demonstrations let you explore them at your own pace.</p></div>'+
  lesson('01','Feed','Your starting point.','<p>Feed brings the archive together. Choose Images, Music, Notes or All to browse by type. Entries are arranged from newest to oldest, with captions, dates and labels shown when they are available.</p>')+
  lesson('02','Studio','Find something specific.','<p>Use Studio to search the archive by title, artist name, note text or tag. The available type filters help narrow the results. Select a result to find the corresponding entry in the archive.</p>')+
  lesson('03','Explore the details','Small interactions, made to feel natural.',
   feature('Images','Press and hold any image for two full seconds. A small progress line follows your hold; once complete, that image stays sharp while the other images soften. Lift your finger too early and the focus action is cancelled. Tap anywhere outside the image group to return all images to their normal state.',{heading:'Image focus demonstration',content:'<div class="jl-hold" id="holdDemo"><div class="jl-tiles">'+[1,2,3].map(n=>'<button type="button" class="jl-tile t'+n+'" aria-pressed="false" aria-label="Demo picture '+n+'. Hold for 2 seconds"><span class="jl-fill"></span></button>').join('')+'</div><p class="jl-say" role="status">Hold a picture.</p></div>'})+
   feature('Music','Choose Play on a music entry to open the glass-style player. The player keeps the track title visible while showing elapsed time and playback progress. Use its controls to pause or resume, move through the track, adjust mute, or close the player. When a track finishes, the next available track can continue automatically. Supported phones may also show playback controls on the lock screen.',{heading:'Music player demonstration',content:'<div class="jl-music" id="musicDemo"><button type="button" class="jl-orb" aria-label="Play the silent demo" aria-pressed="false"></button><span><b>Demo track</b><small>Silent preview</small></span><output>0:00</output></div>'})+
   feature('Notes','A note card shows a short preview of the writing. Select the card to open the full note in its own viewer; close the viewer to return to the Feed. The full view includes the title and note text, with word count, tags and date shown when those details are available.',{heading:'Note expansion demonstration',content:'<button type="button" class="jl-note" id="noteDemo" aria-expanded="false"><b>A demo note</b><span class="jl-short">The first lines show on the card…</span><span class="jl-long" hidden>The first lines show on the card, and the rest opens in a reading view.</span><small>Read note</small></button>'}))+
  lesson('04','Moving between sections','Choose a category or move through the collection.',
   '<p>Use the category labels to switch directly between Images, Music, Notes and All. On a touch screen, swipe horizontally across the demonstration area to move one section at a time; the active label updates with it. You can also select a label directly. This example previews the interaction—the main Feed remains the place to browse the actual archive.</p>'+
   '<div class="jl-demo-wrap"><p class="jl-demo-heading">Section navigation demonstration</p><div class="jl-demo" id="swipeDemo"><div class="jl-tabs" role="group" aria-label="Demo sections">'+['Images','Music','Notes','All'].map((n,i)=>'<button type="button" aria-pressed="'+(i===0)+'">'+n+'</button>').join('')+'</div><div class="jl-pad" aria-live="polite"><strong>Images</strong><span>Swipe here</span></div></div></div>')+
  lesson('05','Getting around','The header is your quiet control strip.','<div class="jl-feature"><div class="jl-feature-copy"><h3>The header</h3><p>The Cowcos mark returns you to the top of the archive. Search opens the quick search for entries, while the menu reveals Feed, Studio, Profile and Learn, alongside Sign In and Policies &amp; Support. On smaller screens, the menu takes the place of the About control.</p></div><div class="jl-demo-wrap"><p class="jl-demo-heading">Header detail</p><div class="jl-header-art" aria-label="Illustration of the Cowcos header"><span class="jl-header-mark"><i></i><b></b></span><span class="jl-header-word"><strong>Cowcos</strong><small>COLLECTED MEMORIES</small></span><span class="jl-header-spacer"></span><span class="jl-header-search" aria-hidden="true"></span><span class="jl-header-menu" aria-hidden="true"><i></i><i></i></span></div></div></div><p>Use the back arrow or your phone’s Back control to close the current view and return to the previous one.</p>')+
  lesson('06','Profile','A personal identity, shaped by its owner.','<p>Choose Profile from the menu to open the compact profile card. The archive owner can update its details at any time using Edit; visitors see only the information that has been added.</p>'+feature('Identity','Set a display name, add an optional profile picture and write a short bio. A gender symbol can appear beside the name when selected; it can also be hidden.',null)+feature('Language &amp; links','Choose a language or enter another one. Add up to five social links from the supported platforms; only links added by the owner appear on the public profile.',null)+feature('Profile photo as header mark','The owner can switch on “Use profile photo as logo”. When enabled, the photo appears inside the existing square in the header. Switch it off to restore the original Cowcos mark. This setting is optional and can be changed later.',{heading:'Profile identity preview',content:'<div class="jl-profile-art"><div class="jl-profile-art-head"><span class="jl-profile-art-avatar">C</span><div><strong>Display name <em>♂</em></strong><small>ENGLISH</small></div></div><p>A short introduction, written by the profile owner.</p><div class="jl-profile-art-links"><i></i><i></i><i></i></div><div class="jl-profile-art-rule"></div><small class="jl-profile-art-foot">OPTIONAL DETAILS · OWNER CONTROLLED</small></div>'})+ '<p class="jl-profile-note">The profile also includes a live Archive Index, built from the published entries already loaded for the Feed. It shows the total entry count, separate Image / Music / Note counts, a collection fingerprint bar with the visual, text and sound percentages, the latest addition with its type and date, and the first-entry and last-updated dates. The overview refreshes when the Feed archive list updates; it does not create a second copy of the archive or require extra profile fields. Profile details remain separate from archive entries.</p>')+
  lesson('07','Access','How archive permissions work.','<p>Archive management is limited to accounts explicitly approved by the owner. Sign in with the account you want authorised. If access is not enabled, open Policies &amp; Support and choose “Request archive access”. Include the email address associated with the account you intend to use. Approval applies to the verified account; signing in alone does not grant permission to add, edit, publish or remove entries.</p><p class="jl-profile-note">Never send your password, one-time sign-in code or recovery credentials when requesting access. The owner only needs the account email to identify the correct account.</p>')+
  lesson('08','Policies &amp; Support','A clear route for questions and reports.','<p>Use Policies &amp; Support for technical issues, questions about an entry, feedback, access requests, permission enquiries or copyright concerns. Include the page or entry involved and describe what you need help with. The current contact action opens an email draft; the website does not yet receive or track support tickets directly.</p><button type="button" class="jl-legal-action" data-go="support">Open Policies &amp; Support</button>')+
  lesson('09','Managing the archive','Owner controls stay out of the way until needed.','<p>Only an approved archive owner sees the management controls. The <strong>Manage</strong> button is beside <strong>+ Add</strong> in the Feed toolbar. It is off by default, so Edit and Delete stay hidden while visitors browse. Turn on Manage to reveal the Edit and Delete controls on entries; choose Done to hide them again. This applies across Images, Music and Notes. Use + Add to create a new entry. Edit opens the entry editor, where the owner can update its content and optional details; Delete starts the separate removal confirmation. Signing in alone does not grant owner permissions.</p>')+
  '<section class="jl-ending"><h2>That’s all you need to know.</h2><p class="jl-ending-line">The rest is yours to discover.</p><p>Take your time. Explore what catches your attention, return to what you like, and let the archive unfold naturally.</p><p class="jl-signature">Cowcos — a personal archive.</p></section>');
 const faq=(q,a)=>'<details><summary>'+q+'</summary><p>'+a+'</p></details>';
 const SUPPORT_EMAIL='Telekinesisk8@gmail.com';
 const support=page('jayeSupport','Policies &amp; Support','',
   '<section class="jq-faq"><div class="jq-faq-head"><span class="jq-panel-index">02 / QUICK HELP</span><h2 class="jv-label">Before you send</h2><p class="jq-faq-lead">A few quick answers that may save you a message.</p></div>'+
  faq('How do I view an image on its own?','Press and hold an image briefly to focus it. Tap outside the image to return to the archive.')+
  faq('Why is a track silent?','Playback begins when you press Play. Check your device volume and make sure the player is not muted.')+
  faq('Something will not load.','Check your connection and refresh the page. If it keeps happening, include the entry title and what went wrong when contacting Cowcos.')+
  faq('Can I submit something to the archive?','The archive is curated by Cowcos. Use the contact details in the Contact section to ask about a contribution.')+
  faq('Can I reuse content from the archive?','Please request permission from the relevant rights holder before reusing original content, visuals, or code.')+
  '</section>');

 const legal=page('jayeLegal','Legal &amp; Policies','Legal &amp; Policies',
  '<div class="jlegal-intro"><p class="jlegal-kicker">COWCOS / SITE INFORMATION</p><p>This page explains the terms for using Cowcos, how the archive is currently operated, and how its original material may be used.</p><p class="jlegal-updated">EFFECTIVE 4 DECEMBER 2026 · LAST REVIEWED 4 DECEMBER 2026</p></div>'+
  '<nav class="jlegal-index" aria-label="Legal sections"><a href="#jlegal-privacy">01 Privacy</a><a href="#jlegal-terms">02 Terms</a><a href="#jlegal-rights">03 Copyright</a><a href="#jlegal-license">04 License</a><a href="#jlegal-contact">05 Contact</a></nav>'+
  '<section class="jlegal-section" id="jlegal-privacy"><h2>Privacy Policy</h2>'+
   '<h3>1. Purpose and application</h3><p>This Privacy Policy explains how Cowcos approaches information that may be provided, generated or made available when a person visits, browses, or communicates through the website. Cowcos respects the privacy of its visitors and seeks to handle personal information with care, discretion and for legitimate purposes connected with operating and maintaining the archive.</p><p>By using the website, you acknowledge that information may be handled as described in this Policy. If you do not agree with these practices, please discontinue use of the relevant features and refrain from providing personal information through the website.</p>'+
   '<h3>2. Information that may be involved</h3><p>Depending on how you use Cowcos, information may include details you choose to provide when making an enquiry, such as a name, reply address, message or information needed to understand your request. Ordinary technical information associated with visiting a website may also be processed, such as browser and device characteristics, general usage events, network information and diagnostic data.</p><p>Information that is deliberately made visible in a public profile, archive entry, comment or other published area should be regarded as public. Please do not submit private correspondence, confidential records, passwords, financial details, authentication codes or information about another person unless you have a lawful basis and clear authority to do so.</p>'+
   '<h3>3. Use of information</h3><p>Information may be used where reasonably necessary to present and maintain the archive, respond to enquiries, review access requests, protect the integrity of the website, address misuse, resolve technical issues, and comply with applicable legal obligations. Cowcos does not intend to use information supplied through a support enquiry for unrelated purposes.</p>'+
   '<h3>4. Public material and disclosure</h3><p>Content intentionally published as part of the archive may be viewed by other visitors and may be copied, saved, linked to or otherwise handled by persons outside Cowcos. Publication should not be treated as confidential communication. Cowcos cannot control independent copies, screenshots, browser caches, search indexing or subsequent use by third parties once material has become publicly accessible.</p><p>Personal information is not intentionally made public merely because a visitor contacts Cowcos. Information may nevertheless be disclosed where the visitor asks for it, where disclosure is necessary to provide a requested service, where it is reasonably required to protect the website or others, or where disclosure is required or permitted by law.</p>'+
   '<h3>5. Third-party services</h3><p>Some website functions may rely on independent service providers or external resources. Those providers may process limited information in accordance with their own terms, privacy notices and settings. Cowcos does not control the privacy practices of independent providers and cannot make representations on their behalf. Visitors should review the relevant provider notices where they wish to understand those providers’ practices.</p>'+
   '<h3>6. Storage, retention and security</h3><p>Information is retained only for as long as it is reasonably required for the purpose for which it was collected, for legitimate operational needs, or to meet applicable legal requirements. Actual retention may vary according to the nature of the information and the circumstances in which it was received. Cowcos takes reasonable steps intended to protect information against unauthorised access, alteration, loss or disclosure; however, no website, transmission method or electronic storage system can be guaranteed completely secure.</p>'+
   '<h3>7. Your choices and requests</h3><p>You may choose not to provide optional information and may browse public areas without submitting an enquiry. Where applicable law grants rights to request access to, correction of, or deletion of personal information, you may raise a request through the contact details in the Contact section. Cowcos may need sufficient information to understand and verify a request before acting on it, and certain information may need to be retained where the law or legitimate operational requirements permit or require this.</p>'+
   '<h3>8. Children and responsible use</h3><p>Cowcos is not intended to invite children to submit sensitive personal information. Visitors should not provide personal information about another person without appropriate authority. If you believe personal information has been submitted or published inappropriately, please contact Cowcos with the relevant page or details so the concern can be reviewed.</p>'+
   '<h3>9. Contact and changes to this Policy</h3><p>Questions or privacy-related requests may be sent through the contact details provided in the Contact section of this page. This Policy may be revised when the website, its features or applicable requirements change. The version displayed on this page will be the version intended to apply from its stated review date. Continued use of Cowcos after a revision constitutes acknowledgement of the updated notice to the extent permitted by law.</p></section>'+
  '<section class="jlegal-section" id="jlegal-terms"><h2>Terms of Use</h2>'+
   '<h3>Agreement, scope and permitted access</h3><p>By accessing or using Cowcos, you agree to use the website in accordance with these Terms and applicable law. If you do not agree, discontinue use of the website. These Terms apply to visitors and signed-in users; additional restrictions may apply to approved archive managers. You may browse publicly available material for lawful, personal viewing. No ownership interest or broader licence is transferred merely because content is displayed or can be accessed through the website.</p><p>Management functions are restricted to accounts expressly approved by Cowcos. Signing in alone does not confer authority to add, edit, publish, reorganise or remove entries. An approval may be limited, suspended or withdrawn where access is no longer authorised or where the security or integrity of the archive requires action.</p>'+
   '<h3>Rules of conduct and prohibited activity</h3><p>You must not attempt to access restricted areas, accounts, records or storage; bypass authentication or authorisation controls; probe, scan or interfere with the website or its infrastructure; introduce malicious code; disrupt another visitor’s use; or use the service for unlawful, deceptive, abusive or infringing purposes. You must not misrepresent your identity or authority, misuse another person’s account, or attempt to obtain credentials or private information.</p><p>Automated scraping, bulk downloading, systematic extraction, mirroring, republication or commercial exploitation of the collection is not permitted without prior written permission from the relevant rights holder. This clause does not restrict activity that applicable law expressly permits and that cannot lawfully be excluded.</p>'+
   '<h3>Availability, maintenance and changes</h3><p>The website and archive are provided on an “as available” basis. Features, content, access permissions and technical arrangements may be modified, suspended or discontinued, with or without advance notice where circumstances reasonably require. Entries may be corrected, moved, restricted or removed. Cowcos does not guarantee uninterrupted operation, permanent preservation of any entry, error-free performance, or compatibility with every device, browser, network or assistive technology.</p>'+
   '<h3>Third-party services</h3><p>Sign-in, hosting, storage, analytics and externally loaded resources may depend on third-party providers. Their services are subject to their own terms. Cowcos does not control their independent services or policies.</p>'+
   '<h3>Disclaimers and limits</h3><p>To the maximum extent permitted by applicable law, the website is provided without warranties or guarantees that are not expressly required by law. Cowcos does not warrant that content will always be accurate, complete, available, current, secure or suitable for a particular purpose. Visitors are responsible for their own use of the website and for verifying information before relying on it.</p><p>To the maximum extent permitted by applicable law, Cowcos will not be liable for indirect, incidental, special, consequential or punitive loss, loss of data, loss of opportunity, or interruption arising from use of or inability to use the website. Nothing in these Terms excludes or limits liability that cannot lawfully be excluded or limited. You remain responsible for complying with applicable law and respecting the rights of others. No right is granted except as expressly stated in the Content &amp; Copyright or Code &amp; Software License sections.</p></section>'+
  '<section class="jlegal-section" id="jlegal-rights"><h2>Content &amp; Copyright</h2>'+
   '<p>Unless a page or item says otherwise, original Cowcos branding, interface design, written material, visual compositions and original code are reserved to the relevant creator or rights holder. © 2026 Cvechz. All rights reserved.</p>'+
   '<p>Some entries may contain music, images, names or other material owned by third parties. Displaying an item in the archive does not mean Cowcos owns it or grants visitors permission to reuse it. Rights in third-party material remain with their respective owners.</p>'+
   '<h3>Permission, attribution and reuse</h3><p>Do not copy, reproduce, adapt, translate, distribute, publicly display, communicate, sell, license or incorporate original archive material, branding or interface elements into another product or project without prior permission from the relevant rights holder, except to the extent an applicable law or express licence permits the activity. Permission must be obtained from the person or entity that actually owns or controls the relevant rights; contacting Cowcos does not guarantee that Cowcos can license third-party material.</p><p>A request should identify the exact item, the rights being requested, the intended audience, distribution method, territory, duration and whether the use is commercial. Credit or attribution alone does not replace permission where permission is required.</p>'+
   '<h3>Notices of alleged infringement</h3><p>If you believe that material displayed through Cowcos infringes a copyright or other right you own or are authorised to enforce, send a notice to the contact address below. Identify the protected work, provide the exact page or media URL, describe the material complained of, explain your ownership or authority, and provide a reliable method of contact. Include any supporting information reasonably necessary to assess the notice. Do not submit false, misleading or knowingly incomplete claims.</p><p>Cowcos may request clarification, temporarily restrict access, remove material or take another proportionate step while a notice is reviewed. Submission of a notice does not guarantee removal, a particular outcome or a response within a fixed period. Cowcos may consider counter-information and applicable legal requirements before taking further action.</p></section>'+
  '<section class="jlegal-section" id="jlegal-license"><h2>Code &amp; Software License</h2>'+
   '<img class="cowcos-license-image" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAhwAAAF+BAMAAAA7BN6DAAAAGFBMVEX49/Shn59naGoUFRilX2XNqavAwL59foD2UgIPAAAPWklEQVR42u3dTY8c13XG8f9TZA+bcqQ6p2nRUoBYVS0giyiAKQla2UFoxFoECqAWIi6yytCLrOV8kCTfQNI6MTIBkpVjWAZkJEFiiw4UIAhgspkAjvU2dYs2wx6O2CeL6uHMUC2JNGyJwzm/BTldb911+tate7pu3YKUUkoppZRSSimllFJKKaWUUkoppZRSSikdc5NnG6pnGyZUDS16UuhJ4MyzzQO+59W6aW3nero7Y25yOc/UU6b1iXNqOn/Aw3FyzTTdugzLy2ea/7ETIqr4ERv2w6rSrcscw9JhBU4EhWJ1LxRwMwg40R7dHR3NRrO9P7kwY8TsLkuH3VqVErCrCmKImpZlYm8d0WB89U2+ysmvvf3+ya/vjtgdPc/37rZ0lNX/EYpCQRBA8JMrOqqF4xLwgxm/x634j13+fuutL/DG3YbDIYQRVXCOEIRQiO7IHivPzdDv9qMTsxP21GgXnr7O+bs8WJbVtH6rmvpPAoKy7J/RD8sz+kBP93FEo7FrWy+8+cIWoxc+/BtGu/Cd0Yd33+6oGqqmgSdNz4CebNGTLUyfsWyUpZRSuneCTbCzAgPY2GBI3YbzigzbZNNg49jEA/ANMF1E2puyKWFwFgM2hZnYPBbhcPAR0qZAdnEIh70EIEmGtIEQyqMppZRSSimllD7T5PWwu78QG+UBC8e6CwvP3n0wv5MFKqWUUkoppZRSSikdbW7mtimZD/088E2TmUv4qgfQg6paPzmKLEpAQKjbIijXIx74knBizbTTwOl/XsDCFsuHFzu2GLMY79yy02MtxovjVjqioAjA4QtgnZcCQEdn2fkppZRSSimllD4v6zKyKcs50Mw/de0pbJcHPaMtVoDq07uInVle7hv2fxH6lGzXjmY4uijA8sqnrvzEnA9E1ey9nnziDqs9muFYfcl3dxRcZ/83sk9Z4wj8mLau5+Bo+KqjQ21cgSmXmUTPIwW1bBcmNtQYAv4LrybbTGy7qFn6lWHp5TWWFUuGLXhUdhmvJstyBEvHSgvPbF87x5nl/GmYNt7CZFlaqieuTIdFmr2v/UQ3TCqcWfbnYNp86+nGz8F0+1qDprXOAcsjebAMtqG6VbahmS//nW22Pwj0xHxb+JW4agCXzgjolh1EXLWYdx1PzD+AbV3+i+ryttAjZdvpuHJZdMtSjm44gIuFKFqCGRR+jpZwhaZQGoBb82fODbXnLShgUC3h5xBEEKIKotqrNQRHOhxbBebC3WzYIwEduK9OIR/8aG90pOl0OI9KfuhajNyPSjX6cVXpnScav7Pvud8+icRb5wA4Ub91Zn/pwysfpRFy7iIcyztHC4u9CVZYDkdA8xbl4XVLb885StYdLLuAGqAYNCGobL/l4Ag2mgMnlkOh0uFtGnwTjszoBdXHNJfCCMKQRQW+d2xU0DI3bu2trJOAzmFYAU4sBe1+VbEUXILgJsDo3FEMxxOaVBMm1SvLEzaZc6nVl5moOWVtXG0m23SthvROrabvEFVV5q2spZTf4mo7eZhJZRPZRMQ1myzxyiay0O59f6L92Nt7QkRRu5zDn29d5uJW9EbHNK6w3yptiSswqa8wjbl1TJdzplzGCe1tIa6sXpaJPfBjFqaUUkoppZRSSimllFI6Frw90A/K7pwrYHWTz4F5Jg78LK+9uTo8aZisj3az0oFFbO2HstU/AjjFRz6gYXtXiXV4s+jw9j/J2s5QXXFw5DhuMhkyx3FcJmOC4wwv3E2GbzhOg0wmxzG5bFhlWHvvLkOwDpe02haSVgubA7b602wmczn48EEA3Nwcf1yGy0EYLvZmymRuMhMankuFDzsi193c1rjuXjjGcd1Ox6JaeIwXG6PS7iz82njMzsJjrMWCiOu++bPC6WrnxmPjnXGB6zs8tGChx9RrYUULxfilS+PFDfNxYayFFnY6xn1ZLMYLdmwH3fDeCrLxWDd2rFjZGY8XjBenC4/9bAzz0/2N6vQN3dDCy9itMEZlZzxmsTi9c6M6fQMxVuzIXpqzGLN4fKx+sWAxHi/0WL9ggU6NN//FerSIh+7iPr71HRpuBiEiKMMV244geggKJQxuBq/Oge2glFIMhMIK1kPEKAzgNQBenGMKNoFCvSq+8WWDoHOgtk50Dhp6CnTG1eHSFzy6PXyiUDcHKET0oNWs8BI9sDVsNspwNbQfHlBlQOE1IghU+OUOln3hePRWDIVCeDE1EoKQoWKHjtJogN5k75kRppoeeN1QwGs+Wy3XO1YwvDcBQTGZQCEMXGAhZMLfdcKxMgnZUDWYAqjwd32oFGzvErLqnhFaVWQGxQkH+vrj66Rfe0WM1r/33QxlqM1PmLm2Vl+/mV/irX9tBPolw/Ercse7y0gppZTuO7buhd3ZeJMxNJ0OLjk0mQ5twQ9keB9tQdhHWxVrmhnSJyxgH1l//44Rs9utoU886669gcP3EjaTHPmQuw2ZFEOzWqt0ycFkaEjV7BVzc1ulTxtfwnFzG5Ir9IoP+Z1wvoXOIslxuYfbkOphuLkP7ybbSyN9SOZg+CSrxGxILVczHczNDdxXCzA0ch2nuBq3yiXsEwKytpHebfQ0xTqnPitUOitN59q4bgxN5KAudWkuUoIodU9HZ2awhVknK9HVYvdddWYehaDug/irOk7ReUSPvYq9JzNKJetqdVCLulfZCKMTXd2B2OyFB+YRQ5LeVbLOO9FEV/eoN/tTBUWdIPpiEKWoeEfdGRCSOixiXvdRgNLoXlM44mpdoOfmNgHUENs3d4kS/SYMHc3jL4sNaQcGXJmj/y4vzimdgbZXHVSv9MOXMQKKv8eQC/ZDTlQD24WrNbf7de9SYpVuGWwFUQpxZT8FG3otxnzYAt38tQMHSj1fZVtDOS8A26usbrWBEt29hcMJhUyzoPjeYVuck8iw11E3703Wm3EgVXOjh9fNa4GKwyS89EM10tfvg1FqwAjF0Kd5SBOHvfGgr4fcENtr1BcPAb3t7bKHQ3gILq4W96AYHo7qVaKHdw70GISHg4VBb3g0/ZEYosbWVrR+j1X+HdW33V0yeD//Nvmry74ydUsppXSfkmG2f5ozW3MuNG5f3rJDmRb7t4vdMW//etj92RJad2tgVZeofdW0K3gohkYjxUut6GvhHR4eooD1NYaimBWFKFhnnSkEnWofrkpEcSjW14oqihXZfXgL5bpG+qgYdECoAyg2pEIUdRu9GbasNkwdZlEgFAVkhnqC6Gs6OkoQFKJ0ClHMiL6EophFCd2ft9ZWaxO4leFyTWcvzg/M6+ZR4J2yl0bVKoBKN6f/P26nIYcV7+asLoXFPFAhdETCIeuGK8QGGM7rxnAdMJyQOdfCCac3CKPG6EMGNxFEf/vCeewlbBba+0HIegPqo/OgY2WzP6WUUkoppZRSSimllFJKKaWUUkoppZRSSimllFJKKaWUUkpH1mg2ml0YMePChQuj2QWAC6PZsdj1dfeynjT637f3f/DVt/vdL77//O73X/7Hr3zxw63jEI61I0M9fR6+ffI853fPn58NYx0fE2vD8Z03Zj8+72/slZ+T3eztrEJSSimllNKRtPGgNNzbAy/s8Lz98dQEqvZfHG7t2+32/6EnFAnu7wGQ1uYsV2UTt4lNbGIIV4vLJlaZ2qqZeIOqVi0Ta9WiVlIbqgwza6tWr1gro6maiWniDUyaiZqqqRo1VUPVmCbeqsUqu7/Cse5hRnrCx4uy+NIjJ8c7tthxdi7+J6eod05ZWbAD79qi/sMf97HYKf4n/1QVW6iHunDab54uxS5RfnNcePin46Iby1sLZ+fGQ4/ceqfeOX16+Q727qmdcV/sHSu/PSr3f+m40nVBy81SaggvvNpjw0DSFiVY4tqKody/CqHbAwn2pUPhWNfBrgVoRxAF3gHBthxCFiBKe7Pc/3WHkCGrzIZR2IULM7NJgwNq5FUrMTxZq3K5XBsyJFwuM5cN4xRLbgCnZEgm01kmJqNyNTKZHd06dnIgZHYgevfIuN9r1JRSSimllFJKKaXP1Yn9Lj+6/Q9a9+gyAZxdvTCwO3r43M3TzuxQAmUHZ/lHFvk8MlpjitRONEVqqoaJa6q2atRMjAlTTSVQe6pVU7UfgtoJU6mZfNOZSt5MgFZSC5VNmNKqpWqG/kNV21Ztq7by1irDzZhIaqNqNKFqKtdUVasGrLGpWnn7+ZUOmVujqpKba9KacE2qqhKiaWSVXO6gqVdqVTlUmg4dOyo5LtfUkElV5W6auplVE7xyKrzySl6pmlQVrsbMTVM7V8m9csPlmlSqKrWOt45bK/v8SocKKsSqe08nBwoRMkzgYVjUQqU371WHgChGXFSA40EUopIPR08UqCxQDZhqAmKDCIwGTIXoexzVCAwKRDhw7WpxClF9fv1BJBsOWn0LZDLY0BRYhQOvnEbI5bKJydnAcWQCHMdchm+sOgH5aqoM8NU3LZzVNAeXKt+QDV2Phrcbeg8Nj3O8Hx5drzW12l3XkPfAPvJueJ7RUkoppZRSSimllFJKKaWUUkoppZRSSimllNLnZ113WVmpUYhiRDlW4Vh7l3WpFRCCkjdYr0qNCTaP9Dc9s9GMk1zALujl5zXjGzw/evSkvWw2ms3Oz9asU33MtoIS8NqR/krLcx9uMXv0w+dL/PG3d/9ga6RHiac4/93nnrNfbHH9HsLxIBhx0uApdl+Gk5e+f544z4dvw4nd7z31Mas8wOH42m+8NXsaff/km3+nLc7/Ebv/Vhjd4o2vO5eYnfzXrBJTSr8i68ZJp7Fropn09XhH2E0dn7ZYtTZE5RyNuV5qYkLbHKOW6bpw2Lwso1Znrxdq+r453uEohsS17gmMnvqDa5vHu+74nVPvPf6/D/308Z9+wX72lTLZeOPYZ/0H85tNUkoppZRSSimlI5HQrp4VavsJ7gF/pkNj763Nh2HTwDbvmPiZMyE2sBGAbwiEYZgk3WNANjDZkN9vAI75/l4ZBpsbDMsYuA37bBi+t5hjGoYSG/4xXWTzs4uMzORukmATl8mF4S7pXgYi05o/zwI8ujfRVgMuXjRgb9sOsHH28LY28E1Y/WqycajYfQalw8xsGAkOvyiXcFxn7610pJRSSimllFJKKaWUUkoppZRSSimldF/6f1Un5wBMKns2AAAAAElFTkSuQmCC" alt="Cowcos rights and software licence notice">'+
   '<p class="cowcos-license-caption">Visual summary of Cowcos’ rights notice. The full terms below govern; this is not a government-issued certificate or a substitute for a separate third-party licence.</p>'+

   '<p><strong>No open-source licence is granted for the original Cowcos website.</strong> Unless a file or component carries a separate licence notice, the original source code, interface, design system, branding and original creative assets are proprietary and all rights are reserved.</p>'+
   '<p>You may load and use the website through an ordinary browser for its intended public-facing purpose. Except where a separate written permission, third-party licence or non-waivable legal exception applies, you are not granted permission to copy, modify, adapt, reverse engineer, redistribute, sublicense, publish, sell, host or create derivative works from the original Cowcos code, design system, branding or creative assets.</p>'+
   '<p>Third-party libraries, fonts and services remain subject to their own licences and terms. Their inclusion does not place the original Cowcos code or creative work under those licences. Where a separate third-party licence applies, that licence governs the relevant component.</p>'+
   '<p>This statement does not claim ownership of third-party material, does not replace any licence notice accompanying a third-party component, and does not restrict rights that cannot lawfully be restricted. If a specific file or component contains a separate licence or attribution notice, that notice governs the relevant material to the extent of its terms.</p></section>'+
  '<section class="jlegal-section" id="jlegal-contact"><h2>Support &amp; Contact</h2>'+
   '<p>For access requests, technical issues, privacy questions, permission requests or copyright concerns, use Policies &amp; Support in the site navigation. Its current report action opens an email draft; the message is sent only if you choose to send it from your email application.</p>'+
   '<a class="jlegal-contact-link" href="mailto:Telekinesisk8@gmail.com">Telekinesisk8@gmail.com</a>'+
   '<p class="jlegal-note">Please include enough context to identify the relevant page or entry. Do not include passwords, one-time codes or unnecessary sensitive personal information.</p></section>'+
  '<p class="jlegal-disclaimer">This page provides general information about using Cowcos and is not legal advice. It does not limit any right or remedy that applicable law does not permit to be excluded or restricted.</p>');
 const legalBody=legal.querySelector('.jv-body');legalBody.querySelector('.jv-title')?.remove();legalBody.querySelector('.jv-foot')?.remove();legalBody.querySelector('.jlegal-intro')?.remove();legalBody.querySelector('.jlegal-index')?.remove();const supportBody=support.querySelector('.jv-body');const quickHelp=supportBody.querySelector('.jq-faq');quickHelp?.remove();supportBody.insertAdjacentHTML('beforeend',legalBody.innerHTML);if(quickHelp)supportBody.append(quickHelp);support.querySelector('.jv-title')?.remove();support.querySelector('.jv-foot')?.remove();legal.remove();

 /* ---------- Opening and closing, tied to the phone's back button ---------- */
 const dialogs={menu,profile},pages={studio,learn,support};
 const known=name=>name in dialogs||name in pages;
 const menuButton=byId('menuBtn');
 let stack=[],whenBack=null,returnTo=null;
 const leaving=new Map();
 function cleanupLearnDemo(){
  stopHold();
  if(ticking){clearInterval(ticking);ticking=null}
  if(music&&orb){music.classList.remove('is-playing');orb.setAttribute('aria-pressed','false');orb.setAttribute('aria-label','Play the silent demo')}
  if(hold){hold.classList.remove('has-focus');hold.querySelectorAll('.jl-tile').forEach(tile=>tile.setAttribute('aria-pressed','false'))}
  swipeFrom=null;
 }
 function show(next){
  const before=stack;stack=next.filter(known);
  Object.entries(dialogs).forEach(([name,el])=>{
   if(stack.includes(name)){
    clearTimeout(leaving.get(el));leaving.delete(el);el.classList.remove('is-leaving');el.style.translate='';
    if(!el.open){el.showModal();el.scrollTop=0}
   }else if(el.open&&!leaving.has(el)){
    const done=()=>{leaving.delete(el);el.classList.remove('is-leaving');el.style.translate='';if(el.open)el.close()};
    // A page opening underneath must not wait, or the panel would cover it.
    if(calm.matches){done();return}
    el.classList.add('is-leaving');leaving.set(el,setTimeout(done,240));
   }
  });
  const top=[...stack].reverse().find(name=>name in pages);
  if(top!=='learn')cleanupLearnDemo();
  Object.entries(pages).forEach(([name,el])=>{
   const open=name===top;
   if(open&&el.hidden){el.hidden=false;el.scrollTop=0;if(name==='studio')drawStudio();if(name==='learn')fillDemo()}
   else if(!open)el.hidden=true;
  });
  document.documentElement.classList.toggle('jv-lock',Boolean(top));
  document.querySelector('.shell').inert=Boolean(top);
  menuButton.setAttribute('aria-expanded',stack.includes('menu'));
  const here=top||'feed';
  menu.querySelectorAll('[data-go]').forEach(button=>button.toggleAttribute('aria-current',button.dataset.go===here));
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
 function back(){
  if(!stack.length)return;
  if(history.state?.pushed){history.back();return}
  const next=stack.slice(0,-1);
  history.replaceState(next.length?{jaye:next,pushed:0}:null,'',address(next));show(next);
 }
 // Close everything, then carry on with what was asked.
 function home(then){
  const finish=()=>{history.replaceState(null,'',location.pathname+location.search);show([]);if(then)setTimeout(then,90)};
  const pushed=history.state?.pushed||0;
  if(pushed){whenBack=finish;history.go(-pushed)}else finish();
 }
 addEventListener('popstate',()=>{
  if(whenBack){const next=whenBack;whenBack=null;next();return}
  show(history.state?.jaye||[]);
 });
 Object.entries(dialogs).forEach(([name,el])=>{
  el.addEventListener('cancel',ev=>{ev.preventDefault();back()});
  // Some phones close a dialog themselves on Back; the record follows.
  el.addEventListener('close',()=>{if(!el.open&&stack[stack.length-1]===name)back()});
  el.addEventListener('click',ev=>{if(ev.target===el)back()});
 });
// Cowcos wordmark: while the drawer is open, the first C and the c of "cos" trade places every 5 seconds.
 // The C shrinks to a c as it crosses and the c grows into a C, so the word always reads Cowcos with a capital first letter.
 (()=>{
  const text=menu.querySelector('.jn-wordmark-text'),chars=text?text.querySelectorAll('.cowcos-char'):[];
  if(chars.length<6)return;
  const first=chars[0],third=chars[3];let first_t=0,every=0;
  const measure=()=>{
   const cs=getComputedStyle(first),pen=document.createElement('canvas').getContext('2d');
   pen.font=cs.fontWeight+' '+cs.fontSize+' '+cs.fontFamily;
   const tall=pen.measureText('C').actualBoundingBoxAscent,low=pen.measureText('c').actualBoundingBoxAscent;
   const shrink=tall>0&&low>0?Math.min(.9,Math.max(.55,low/tall)):.74;
   text.style.setProperty('--swap-dx',((third.offsetLeft+third.offsetWidth/2)-(first.offsetLeft+first.offsetWidth/2))+'px');
   text.style.setProperty('--swap-shrink',shrink.toFixed(3));
   text.style.setProperty('--swap-grow',(1/shrink).toFixed(3));
  };
  const swap=()=>{if(!menu.open||calm.matches)return;measure();text.classList.remove('is-swapping');void text.offsetWidth;text.classList.add('is-swapping')};
  let entering=0;
  const stop=()=>{clearTimeout(first_t);clearTimeout(entering);clearInterval(every);text.classList.remove('is-swapping','is-entering')};
  text.addEventListener('animationend',ev=>{if(ev.animationName==='cowcos-swap-a')text.classList.remove('is-swapping')});
  new MutationObserver(()=>{stop();if(menu.open){if(!calm.matches){text.classList.add('is-entering');entering=setTimeout(()=>text.classList.remove('is-entering'),1300)}first_t=setTimeout(()=>{swap();every=setInterval(swap,5000)},2200)}}).observe(menu,{attributes:true,attributeFilter:['open']});
 })();
 [menu,profile,studio,learn,support].forEach(el=>el.addEventListener('click',ev=>{
  if(ev.target.closest('[data-close]'))back();
  else if(ev.target.closest('[data-menu]'))go('menu',true);
  else {const destination=ev.target.closest('[data-go]')?.dataset.go;if(destination&&destination in pages)go(destination);}
 }));
 menuButton.addEventListener('click',()=>go('menu'));
 menu.addEventListener('click',ev=>{
  const target=ev.target.closest('[data-go]')?.dataset.go;
  if(!target)return;
  if(target==='feed'){home(openFeed);return}
  if(target==='profile'){go('profile',true);return}
  // The sign-in page is its own address: tidy the drawer away first, so Back returns to a clean archive.
  if(target==='signin'){
   if(ev.ctrlKey||ev.metaKey||ev.shiftKey)return;
   ev.preventDefault();home(()=>location.assign('signin.html'));return;
  }
  go(target);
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

 /* ---------- Policies & Support ---------- */
 const text=byId('supportText'),kind=byId('supportKind'),reply=byId('supportReply'),mail=byId('supportMail'),said=byId('supportSaid');
 const updateSupportMail=()=>{
  if(!mail)return;
  const written=text?.value.trim()||'';
  const category=kind?.value||'Message';
  const contact=reply?.value.trim()||'Not provided';
  const subject='Cowcos — '+category;
  const body='Message type: '+category+'\n\n'+(written||'[Please write your message here]')+'\n\nReply email: '+contact;
  mail.href='mailto:'+SUPPORT_EMAIL+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
 };
 [text,kind,reply].forEach(field=>field?.addEventListener('input',updateSupportMail));
 kind?.addEventListener('change',updateSupportMail);
 mail?.addEventListener('click',()=>{
  if(!text?.value.trim()){
   if(said)said.textContent='Add a message first. Your email app will open after you write it.';
   text?.focus();
   return;
  }
  if(said)said.textContent='Your email app is opening with the report addressed to the archive owner. Review the details and tap Send.';
  updateSupportMail();
 });
 updateSupportMail();

 document.addEventListener('visibilitychange',()=>{if(document.hidden)cleanupLearnDemo()});
 // A link such as /#learn opens that page directly.
 const asked=location.hash.slice(1);
 if(known(asked)){
  const first=asked==='profile'?['menu','profile']:[asked];
  history.replaceState({jaye:first,pushed:0},'',address(first));show(first);
 }else if(history.state?.jaye)show(history.state.jaye);
})();
