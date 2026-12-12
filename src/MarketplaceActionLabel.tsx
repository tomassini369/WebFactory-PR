// Adapted from alexmaracinaru/empty-moose-12 (Uiverse, MIT).
export default function MarketplaceActionLabel({text}:{text:string}){
 return <span className="wf-shop-action"><span className="hover-underline-animation">{text}</span><svg aria-hidden="true" viewBox="0 0 46 16" height="10" width="30" xmlns="http://www.w3.org/2000/svg">
        <path transform="translate(30)" d="M8,0,6.545,1.455l5.506,5.506H-30V9.039H12.052L6.545,14.545,8,16l8-8Z"></path>
    </svg></span>
}
