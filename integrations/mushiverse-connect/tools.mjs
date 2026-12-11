// Read-only MCP tool definitions; no production connection.
export const tools = Object.freeze([
 {name:"mushiverse_capabilities",description:"Report integration readiness, not live statistics.",inputSchema:{type:"object",properties:{},additionalProperties:false}}
]);
export function handleTool(name,args={}) {
 if(name!=="mushiverse_capabilities" || !args || typeof args!=="object" || Array.isArray(args) || Object.keys(args).length) throw new Error("Unsupported tool or arguments");
 return {content:[{type:"text",text:JSON.stringify({mode:"read-only prototype",liveData:false,available:["capabilities"],planned:["user_count","sales_summary","catalog_summary","purchase_error_summary"]})}]};
}
