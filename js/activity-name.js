// Keep the filename including .json; match the stored 100 UTF-16-unit limit.
export function activityNameFromFile(name){return String(name || '').trim().slice(0,100).replace(/[\uD800-\uDBFF]$/,'');}
