const fs = require("node:fs");

function findByGuid(nodes, guid, out = []) {
  if (!Array.isArray(nodes)) return out;
  for (const obj of nodes) {
    if (!obj || typeof obj !== "object") continue;
    if (String(obj.GUID || "").toLowerCase() === guid) out.push(obj);
    if (Array.isArray(obj.ContainedObjects)) findByGuid(obj.ContainedObjects, guid, out);
  }
  return out;
}

function summarize(obj) {
  return {
    Nickname: obj.Nickname,
    GMNotes: obj.GMNotes,
    Tags: obj.Tags,
    hasTags: Object.prototype.hasOwnProperty.call(obj, "Tags"),
  };
}

for (const name of ["TS_Save_9001.json", "TS_Save_230.json"]) {
  const p = `D:/Owner/Documents/My Games/Tabletop Simulator/Saves/${name}`;
  if (!fs.existsSync(p)) {
    console.log(name, "missing");
    continue;
  }
  const j = JSON.parse(fs.readFileSync(p, "utf8"));
  console.log("\n===", name, "===");
  for (const guid of ["e7a41c", "119c4e", "9fb097", "fc15a8"]) {
    const hits = findByGuid(j.ObjectStates, guid);
    console.log(guid, hits.length ? hits.map(summarize) : "not in ObjectStates");
  }
}
