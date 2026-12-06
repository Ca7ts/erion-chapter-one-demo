/* Native-art survey additions found by the second full scene inspection.
 * Solid support and visible silhouette remain separate; no new artwork or interactions. */
(()=>{
 const {D,P,box,ellipse}=ChapterSurveyAuthoring;
 const additions=[];
 function add(area,id,foot,body,base,pivot){
  const d=ChapterExpansionSurveys[area];
  if(d.depth.some(o=>o.id===id))throw Error('Duplicate supplemental prop: '+id);
  d.blocks.push([id,D(foot)]);
  d.depth.push({id,path:D(body),box:P(box(body)),base:base*2,pivot:pivot?.map(P),supportIds:[id],supportKind:'ground-support',surveySource:'native-art-second-pass'});
  additions.push({area,id});
 }
 function basket(id,cx,top,rx,ry,bottom){
  const b=ellipse(cx,bottom-ry,rx*.8,ry);
  const v='M'+(cx-rx)+' '+(top+ry)+' Q'+(cx-rx)+' '+(top-3)+' '+cx+' '+top+' Q'+(cx+rx)+' '+(top-2)+' '+(cx+rx)+' '+(top+ry)+' L'+(cx+rx*.8)+' '+(bottom-ry)+' Q'+cx+' '+(bottom+ry*.3)+' '+(cx-rx*.8)+' '+(bottom-ry)+'Z';
  add('oilHome',id,b,v,bottom);
 }
 basket('door-olive-basket-west',282,145,27,10,207);
 basket('door-olive-basket-east',345,151,32,11,219);
 basket('east-wall-storage-basket',1418,430,34,12,509);
 basket('prep-side-wicker-basket',514,852,34,10,907);
 add('oilHome','sort-stool-west',
  'M379 211 L388 211 388 222 379 222Z M404 209 L413 209 414 220 405 220Z',
  'M379 173 L411 173 416 181 414 192 410 195 414 218 406 221 401 197 391 198 387 221 379 222 381 194 377 191Z',222,[[379,222],[414,220]]);
 add('oilHome','sort-stool-east',
  'M606 231 L614 231 614 245 606 245Z M636 229 L644 229 646 243 637 243Z',
  'M604 194 L640 194 646 202 645 217 640 220 646 242 638 245 631 224 618 225 614 245 606 246 607 222 602 218Z',246,[[606,245],[646,243]]);
 add('oilHome','press-side-stool',
  'M1200 312 L1209 312 1209 326 1200 326Z M1239 306 L1247 306 1249 321 1240 322Z',
  'M1198 273 L1228 264 1249 274 1250 286 1244 290 1249 319 1241 322 1235 294 1212 300 1209 325 1200 327 1201 295 1197 291Z',327,[[1200,327],[1249,322]]);
 add('oilHome','bedside-candle-stand',
  'M1102 749 L1110 749 1111 767 1101 767Z M1141 746 L1150 746 1152 762 1142 765Z',
  'M1099 704 L1110 699 1111 678 1116 677 1117 699 1145 704 1155 713 1153 725 1148 728 1152 762 1143 765 1137 733 1113 733 1111 767 1102 768 1103 729 1098 725Z',768,[[1102,768],[1152,765]]);
 add('court','ledger-reading-stool',
  'M1395 419 L1402 419 1403 433 1395 433Z M1423 417 L1429 417 1431 431 1424 432Z',
  'M1391 394 L1419 391 1430 399 1431 408 1426 411 1431 431 1424 433 1418 414 1405 416 1403 433 1395 434 1397 413 1391 409Z',434,[[1395,434],[1431,432]]);
 // Benches by the temple sit partly outside the walkable garden edge.
 // Keep their actual feet registered instead of relying on that edge as a substitute.
 add('court','temple-west-stone-bench',
  'M558 190 L568 190 569 204 557 204Z M599 190 L610 190 611 204 600 204Z',
  'M556 178 L607 178 612 182 612 191 607 193 611 203 600 205 594 193 573 193 569 204 557 205 559 192 555 190Z',205);
 add('court','temple-east-stone-bench',
  'M933 191 L943 191 944 204 932 204Z M973 187 L982 187 984 200 974 202Z',
  'M931 181 L980 176 986 181 985 190 981 193 984 200 975 203 969 194 948 197 944 204 933 205 933 194 929 192Z',205,[[932,205],[984,203]]);
 // The hoist sits on a raised timber work platform. The image has no access
 // stair, so the plinth is solid, not a newly invented walkable elevation.
 // Only the timber fascia/legs redraw: the gaps beneath it stay transparent.
 add('entrance','east-hoist-platform-base',
  'M979 440 L1045 420 1189 410 1210 432 1151 455 1094 475 1044 473Z',
  'M974 417 L1008 406 1070 415 1112 409 1183 393 1204 405 1210 417 1090 454 1063 451 979 433Z',475,[[979,445],[1044,473],[1094,475],[1151,455],[1210,432]]);
 add('entrance','east-platform-front-leg',
  'M1081 467 L1095 465 1098 475 1084 478Z',
  'M1082 450 L1095 451 1096 473 1086 477 1082 473Z',478);
 add('entrance','east-platform-west-leg',
  'M1043 460 L1055 459 1057 471 1044 473Z',
  'M1044 444 L1056 447 1055 469 1045 473Z',473);
 add('entrance','east-platform-east-leg',
  'M1137 449 L1149 445 1154 453 1142 458Z',
  'M1138 434 L1149 430 1151 450 1144 455 1138 456Z',458);
 add('entrance','east-hoist-footstool',
  'M981 457 L988 456 990 468 982 469Z M1004 463 L1010 462 1011 474 1005 475Z',
  'M978 439 L992 436 1017 445 1017 449 1010 451 1011 473 1005 475 1003 452 990 447 990 467 983 469 981 446 978 444Z',475,[[982,469],[1011,475]]);
 window.StrictCivicSupplements={version:2,additions};
})();
