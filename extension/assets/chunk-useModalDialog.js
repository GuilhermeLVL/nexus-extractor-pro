import{createLucideIcon as a,reactExports as i}from"./dock.js";/**
 * @license lucide-react v0.546.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const l=[["circle",{cx:"12",cy:"12",r:"10",key:"1mglay"}],["path",{d:"M12 18a6 6 0 0 0 0-12v12z",key:"j4l70d"}]],f=a("contrast",l);/**
 * @license lucide-react v0.546.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const s=[["path",{d:"M8 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h3",key:"1i73f7"}],["path",{d:"M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3",key:"saxlbk"}],["path",{d:"M12 20v2",key:"1lh1kg"}],["path",{d:"M12 14v2",key:"8jcxud"}],["path",{d:"M12 8v2",key:"1woqiv"}],["path",{d:"M12 2v2",key:"tus03m"}]],h=a("flip-horizontal",s);function k(c){const n=i.useRef(null);return i.useEffect(()=>{const t=n.current;t&&(c&&!t.open&&t.showModal(),!c&&t.open&&t.close())},[c]),i.useEffect(()=>{const t=n.current;if(!t)return;const e=o=>o.preventDefault();return t.addEventListener("cancel",e),()=>t.removeEventListener("cancel",e)},[]),{dialogRef:n,onBackdropClick:t=>e=>{var r;const o=(r=n.current)==null?void 0:r.getBoundingClientRect();if(!o)return;e.clientX>=o.left&&e.clientX<=o.right&&e.clientY>=o.top&&e.clientY<=o.bottom||t()}}}export{f as Contrast,h as FlipHorizontal,k as useModalDialog};
