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
  // SAMPLE PAGES so you can see how the room is built. Edit them, add more blocks, or delete them and start fresh.
  pages:[
   {
    title:'Welcome to the room',
    image:'/assets/room/sample-1.svg',
    caption:'Caption: one short line about the picture.',
    text:'This is a sample page, so you can see the layout. Every page has a title, a picture (or a video), a caption under it, and some text.\n\nSwipe left or right, or use the arrows at the bottom, to move between pages.'
   },
   {
    title:'Words only',
    text:'A page does not need a picture. Leave out image and caption and it becomes a page of text.\n\nA blank line starts a new paragraph.'
   },
   {
    title:'Make it yours',
    image:'/assets/room/sample-2.svg',
    caption:'Replace this picture with your own.',
    text:'To change the room, open assets/profile.js, find room and then pages. Edit the title, image, caption and text of each page, copy one block to add a page, and delete these samples when you are done.\n\nPicture and video links must start with https:// or point to a file inside this site.'
   }
  ]                              // one entry per page, shown in order with a 1/N counter, e.g.
                                 // {title:'Can you hear me?', image:'https://…/photo.jpg', caption:'two channel video, 01:06 minutes, 16:9, 2021', text:'First paragraph.\n\nSecond paragraph.'}
                                 // use video:'https://…/clip.mp4' instead of image for a video; every field is optional
 }
};
