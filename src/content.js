/* All user-facing numbers and legal copy live here so Legal/Product can edit one file.
   ILLUSTRATIVE: written for the prototype, not reviewed by counsel. Replace before launch. */
(function(root,f){var m=f();if(typeof module==="object"&&module.exports)module.exports=m;else root.OH_CONTENT=m;})(this,function(){
  return {
    methods:{
      ach:{name:"Bank transfer (ACH)",sub:"No fee · 1–3 business days",short:"bank transfer",arrives:"1–3 business days",fee:"No fee",min:1,max:100000,
           note:"US bank accounts only. You can start trading with part of the deposit while it clears."},
      wire:{name:"Wire transfer",sub:"Same business day · your bank may charge a fee",short:"wire transfer",arrives:"Same business day if received by 3:00 PM ET",fee:"OANDA charges nothing; your bank may",min:1000,max:1000000,
           note:"Send the wire from an account in your own name."},
      card:{name:"Debit card",sub:"Instant · Visa and Mastercard debit only",short:"debit card",arrives:"Instant",fee:"No fee",min:10,max:5000,
           note:"Credit cards aren't accepted."}
    },
    reviewNote:"Most reviews finish within one business day. We'll email and text you when you're approved, and you can close this page.",
    riskLine:"Leveraged trading is high risk and not suitable for everyone. Losses can exceed deposits.",
    confirmNote:function(m){return "Funds from "+m.short+" are credited to your OANDA live account. "+m.note;},
    why:{
      title:"Why we ask for this",
      paragraphs:[
        {h:"It's the law.",t:"Federal law (the USA PATRIOT Act and the Bank Secrecy Act) requires us to collect, verify and record information that identifies every person who opens an account. This is part of our Customer Identification Program."},
        {h:"What we check.",t:"Your photo ID (front and back), and that the name, date of birth, address and SSN or ITIN you gave us match it and trusted records."},
        {h:"How we protect it.",t:"Your ID images are encrypted in transit and at rest and are used only to verify you and meet legal obligations. We don't sell them. We may use a verification provider that is contractually limited to the same purpose. We keep identity records for at least five years after your account is closed, as federal rules require."}
      ],
      footer:"OANDA Corporation is registered with the CFTC as a Futures Commission Merchant and Retail Foreign Exchange Dealer and is a member of the NFA. See our Privacy Notice for details."
    }
  };
});
