// Run the actual report handler against the SQL fixture. Mock storage, Resend and network identity only.
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("../../apps/lab-portal/node_modules/typescript");
module.exports = function labEdge(db) {
  let handler, user, pending;
  const tagged =
    (client) =>
    async (strings, ...args) => {
      const statement = strings.reduce((s, t, i) => s + (i ? "$" + i : "") + t, "");
      return (await client.query(statement, args)).rows;
    };
  const sql = tagged(db);
  sql.begin = (fn) => db.transaction((tx) => fn(tagged(tx)));
  class Denied extends Error {}
  const auth = {
    sql,
    Denied,
    identity: async () => ({ id: user }),
    bind: async (tx, u) => {
      await tx`select set_config('request.jwt.claim.sub',${u.id},true)`;
    },
    challenge: async (u, purpose, scope, code) => {
      const context = [u.id, purpose, scope].join("/");
      if (code === undefined) {
        pending = context;
        return false;
      }
      if (context !== pending || code !== "123456") throw new Denied("OTP required");
      pending = null;
      return true;
    },
    failure: (e) => {
      if (!(e instanceof Denied)) throw e;
      return new Response(e.message, { status: 403 });
    },
  };
  const services = { cors: {}, json: Response.json };
  const files = { readPrivate: async () => new TextEncoder().encode("private").buffer };
  const source = fs.readFileSync("supabase/functions/lab-report/index.ts", "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  vm.runInNewContext(outputText, {
    exports: {},
    Response,
    require: (name) =>
      name.endsWith("files.ts") ? files : name.endsWith("services.ts") ? services : auth,
    Deno: {
      serve: (fn) => {
        handler = fn;
      },
    },
  });
  return (actor, id, action, extra = {}) => {
    user = actor;
    return handler(
      new Request("https://example.invalid", {
        method: "POST",
        body: JSON.stringify({ id, action, ...extra }),
      }),
    );
  };
};
