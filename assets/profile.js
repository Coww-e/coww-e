// Fallback profile values. The saved owner-editable profile in Supabase takes priority.
// Empty values stay hidden until the owner adds them.
window.JAYE_PROFILE={
 name:'Cvechz',
 bio:'',            // a line or two about you
 gender:'none',     // none, male or female
 avatar_path:'',    // populated after the first saved upload
 language:'',       // e.g. 'Hindi, English'
 status:'',         // current mood or status
 links:[
  {label:'Instagram',handle:'@cvechz',url:'https://www.instagram.com/cvechz/'}
 ],
 extras:[],         // optional rows, e.g. [{label:'Based in',value:'Your city'}]
 email:'',          // fill in to offer email in Queries & Support
 // The "Visit in room" button under Latest addition, and the full-screen page it opens.
 room:{
  enabled:true,                  // false hides the button
  label:'Visit in room',         // the button text
  pages:[]                       // one entry per page, shown in order with a 1/N counter, e.g.
                                 // {title:'Can you hear me?', image:'https://…/photo.jpg', caption:'two channel video, 01:06 minutes, 16:9, 2021', text:'First paragraph.\n\nSecond paragraph.'}
                                 // use video:'https://…/clip.mp4' instead of image for a video; every field is optional
 }
};
