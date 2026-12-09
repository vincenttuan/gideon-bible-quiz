// Keep the filename including .json; match the stored 100 UTF-16-unit limit.
export function activityNameFromFile(name){return String(name || '').trim().slice(0,100).replace(/[\uD800-\uDBFF]$/,'');}

// Public TV titles omit the file extension, including games already stored in Firebase.
export function activityDisplayName(name){return String(name || '').trim().replace(/\.json$/i,'') || '聖誕聖經智慧挑戰';}
