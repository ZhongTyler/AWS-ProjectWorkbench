export function insideDoor(x,rule){return Math.abs(x-rule.center)<=rule.radius;}
export function validRule(rule){
  return rule&&Object.keys(rule).length===2&&Number.isInteger(rule.center)&&rule.center>=35&&rule.center<=205&&Number.isInteger(rule.radius)&&rule.radius>=2&&rule.radius<=32;
}
export function crossing(rule){
  const positions=Array.from({length:240},(_,x)=>x).filter(x=>insideDoor(x,rule));
  return {first:positions[0],last:positions.at(-1)};
}
