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
 email:''           // fill in to offer email in Queries & Support
};
