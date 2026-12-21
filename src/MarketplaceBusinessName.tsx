// Only restyle an existing, explicit suffix. The displayed name never sets account status.
export default function MarketplaceBusinessName({name}:{name:string}){
 const suffix=/^(.+?)\s+·\s+(PRUEBAS|TEST)\s*$/.exec(name)
 if(!suffix)return <>{name}</>
 return <>{suffix[1]} <span className="mk-name-suffix">{suffix[2]}</span></>
}
