import{createLucideIcon as r}from"./dock.js";/**
 * @license lucide-react v0.546.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const c=[["path",{d:"m16 18 6-6-6-6",key:"eg8j8"}],["path",{d:"m8 6-6 6 6 6",key:"ppft3o"}]],s=r("code",c);/**
 * @license lucide-react v0.546.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const o=[["path",{d:"M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2",key:"975kel"}],["circle",{cx:"12",cy:"7",r:"4",key:"17ys0d"}]],d=r("user",o);function l(e){if(!e||e.startsWith("data:")||e.startsWith("blob:"))return"";let a="";try{a=decodeURIComponent(new URL(e,"https://x.invalid").pathname.split("/").filter(Boolean).pop()||"")}catch{return""}const t=a.replace(/\.[a-z0-9]{2,5}$/i,"").replace(/^\d+px-/i,"").replace(/[_+]+/g," ").replace(/[-.]+/g," ").replace(/\s+/g," ").trim();return t.length<3||/^[0-9a-f\s]{8,}$/i.test(t)||!/[a-zà-ú]{3}/i.test(t)?"":t.length>80?`${t.slice(0,79)}…`:t}function u(e){var a,t,i,n;return((a=e.title)==null?void 0:a.trim())||((t=e.alt)==null?void 0:t.trim())||((n=(i=e.contextualData)==null?void 0:i.caption)==null?void 0:n.trim().slice(0,120))||l(e.src)||"Mídia sem título"}export{s as Code,d as User,u as displayTitleOf};
