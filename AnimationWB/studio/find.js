import {createLookup} from './lookup.mjs';
export const {sourceName,models,weapons,directions,scopeKeys,types,eventName,meta,markers,
 heavy,weaponsOf,emptyFilter,filterCount,uniq,facets,match,search,unavailableReason,explain}=createLookup(window.AWB,window.AWBEVENTS,id=>window.AWBME?.versions?.[id]);
