import fs from "fs";

const json = fs.readFileSync("lib/json/ChronicleTenets.json", "utf8").trim();
const out = `--[[
    Chronicle tenets embedded from lib/json/ChronicleTenets.json
    DO NOT EDIT BY HAND — regenerate: node .dev/scripts/generate_chronicle_tenets_lua.mjs
]]

---@diagnostic disable: undefined-global
local ChronicleTenets = {}

ChronicleTenets.RAW_JSON = [==================================================[
${json}
]==================================================]

function ChronicleTenets.getDecoded()
  if type(JSON) ~= "table" or type(JSON.decode) ~= "function" then
    error("ChronicleTenets.getDecoded: JSON.decode unavailable")
  end
  local decoded = JSON.decode(ChronicleTenets.RAW_JSON)
  if type(decoded) ~= "table" then
    error("ChronicleTenets.getDecoded: invalid JSON")
  end
  return decoded
end

return ChronicleTenets
`;
fs.writeFileSync("lib/chronicle_tenets.ttslua", out);
console.log("wrote lib/chronicle_tenets.ttslua");
