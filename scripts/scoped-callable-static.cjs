"use strict";
const path = require("node:path").posix;
// Narrow static grammar only. Never infer arbitrary wrappers, URLs, variables,
// concatenations, interpolation, or runtime authorization.
const route = "[A-Za-z][A-Za-z0-9_-]{0,119}";
function callableTargets(firstArg) {
  const input = firstArg.slice(0, 512);
  const literal = new RegExp("^\\s*(['\"])(" + route + ")\\1\\s*[,)]").exec(input);
  if (literal) return [literal[2]];
  const conditional = new RegExp("^\\s*[A-Za-z_][A-Za-z0-9_]*\\s*(?:==|!=)\\s*(['\"])[A-Za-z0-9_-]+\\1\\s*\\?\\s*(['\"])(" + route + ")\\2\\s*:\\s*(['\"])(" + route + ")\\4\\s*[,)]").exec(input);
  return conditional ? [...new Set([conditional[3], conditional[5]])] : [];
}

/** Narrow AST proof used only for statically imported named factories.
 * No inferred wrapper, alias, conditional factory body or arbitrary module.
 */
function inspectTopLevelBinding(ts, source, name) {
  if (!source || source.parseDiagnostics?.length) return {bindings:0,found:null};
  let bindings = 0, found = null;
  const countBinding = n => {
    if (!n) return;
    if (ts.isIdentifier(n)) { if (n.text === name) bindings++; return; }
    if (ts.isObjectBindingPattern(n) || ts.isArrayBindingPattern(n)) {
      for (const e of n.elements) if (ts.isBindingElement(e)) countBinding(e.name);
    }
  };
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement)) {
      const clause = statement.importClause;
      if (!clause) continue;
      countBinding(clause.name);
      const named = clause.namedBindings;
      if (named && ts.isNamespaceImport(named)) countBinding(named.name);
      if (named && ts.isNamedImports(named)) for (const element of named.elements) {
        countBinding(element.name);
        if (element.name.text === name && !element.propertyName && !element.isTypeOnly &&
            !clause.isTypeOnly && ts.isStringLiteralLike(statement.moduleSpecifier)) {
          found = {sourceSymbol:name,moduleSpecifier:statement.moduleSpecifier.text};
        }
      }
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) countBinding(declaration.name);
    } else if (statement.name) countBinding(statement.name);
  }
  return {bindings,found};
}
function getUniqueNamedImport(ts, source, name) {
  const {bindings,found}=inspectTopLevelBinding(ts,source,name);
  return bindings===1?found:null;
}
function directCallableFactoryProof(ts, source, declaration) {
  if (!ts.isFunctionDeclaration(declaration) || !declaration.name || !declaration.body ||
      declaration.asteriskToken || declaration.name.text === "onCall" ||
      declaration.modifiers?.some(m=>[ts.SyntaxKind.AsyncKeyword,ts.SyntaxKind.DefaultKeyword,ts.SyntaxKind.DeclareKeyword].includes(m.kind)) ||
      !declaration.modifiers?.some(m=>m.kind === ts.SyntaxKind.ExportKeyword) ||
      declaration.parameters.some(p=>!ts.isIdentifier(p.name) || p.name.text === "onCall" || p.initializer || p.dotDotDotToken) ||
      declaration.body.statements.length !== 1 ||
      inspectTopLevelBinding(ts,source,declaration.name.text).bindings !== 1) return false;
  const ret = declaration.body.statements[0];
  if (!ts.isReturnStatement(ret) || !ret.expression || !ts.isCallExpression(ret.expression) ||
      ret.expression.questionDotToken || !ts.isIdentifier(ret.expression.expression) ||
      ret.expression.expression.text !== "onCall") return false;
  const imported = getUniqueNamedImport(ts, source, "onCall");
  return imported?.moduleSpecifier === "firebase-functions/v2/https";
}

const ENTRY = "functions/src/index.ts";
const KINDS = new Set(["BACKEND_TRIGGER", "EXPORTED_BINDING", "EXPORTED_FUNCTION", "REEXPORT"]);
function buildCallableResolver(rows) {
  const byFile = new Map();
  for (const row of rows) {
    if (!row.file.startsWith("functions/src/") || !KINDS.has(row.kind)) continue;
    const k = row.file + "\0" + row.symbol;
    const list = byFile.get(k) || [];
    list.push(row);
    byFile.set(k, list);
  }
  function localModule(file, moduleSpecifier, symbol) {
    if (typeof moduleSpecifier !== "string" || !moduleSpecifier.startsWith("./") && !moduleSpecifier.startsWith("../")) return null;
    const stem = path.normalize(path.join(path.dirname(file),moduleSpecifier));
    if (!stem.startsWith("functions/src/")) return null;
    const candidates = /\.(?:ts|tsx|js|mjs|cjs)$/.test(stem)
      ? [stem] : [stem+".ts",stem+".tsx",stem+".js",stem+"/index.ts",stem+"/index.js"];
    const available = candidates.filter(f => byFile.has(f+"\0"+symbol));
    return available.length === 1 ? available[0] : null;
  }
  function declaration(file, symbol, seen = new Set()) {
    const key = file + "\0" + symbol;
    if (seen.has(key)) return [];
    const next = new Set(seen); next.add(key);
    const same = byFile.get(key) || [];
    // Multiple declarations cannot be reliably collapsed.
    if (same.length !== 1) return [];
    const row = same[0];
    const location = {file:row.file,line:row.line,kind:row.kind,trigger:row.trigger||null,symbol:row.symbol};
    if (row.kind === "REEXPORT") {
      const local = row.sourceSymbol || symbol;
      const module = localModule(file,row.moduleSpecifier,local);
      if (!module) return [];
      return declaration(module,local,next).map(d=>({...d,via:[location,...d.via]}));
    }
    if (row.kind === "EXPORTED_BINDING" && typeof row.aliasTarget === "string") {
      return declaration(file,row.aliasTarget,next).map(d=>({...d,via:[location,...d.via]}));
    }
    if (row.kind === "EXPORTED_BINDING" && row.factoryImport) {
      const imported = row.factoryImport;
      const module = localModule(file,imported.moduleSpecifier,imported.sourceSymbol);
      const factoryRows = module ? byFile.get(module+"\0"+imported.sourceSymbol) || [] : [];
      // A factory proof must be the uniquely imported declaration itself,
      // never a reexport, alias, inferred wrapper, wildcard or overload.
      if (factoryRows.length === 1 && factoryRows[0].kind === "EXPORTED_FUNCTION" &&
          factoryRows[0].directCallableFactory === true) {
        const factory = factoryRows[0];
        return [{...location,trigger:"onCall",via:[],factoryProof:{file:factory.file,line:factory.line,symbol:factory.symbol,kind:"DIRECT_NAMED_ONCALL_FACTORY"}}];
      }
    }
    return [{...location,via:[]}];
  }
  return target => {
    const candidates = declaration(ENTRY,target);
    const match = candidates.length === 1 ? candidates[0] : null;
    return {target,matches:candidates,staticResolution:!match ? "UNRESOLVED_ENTRYPOINT" :
      match.trigger === "onCall" ? "STATIC_ENTRYPOINT_CALLABLE" :
      match.kind === "EXPORTED_BINDING" ? "ENTRYPOINT_BINDING_TRIGGER_UNPROVEN" :
      "ENTRYPOINT_NOT_CALLABLE"};
  };
}
module.exports={callableTargets,buildCallableResolver,getUniqueNamedImport,directCallableFactoryProof};
