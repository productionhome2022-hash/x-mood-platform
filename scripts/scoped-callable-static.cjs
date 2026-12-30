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

/** A factory object is a narrower proof than a general call expression. The
 * object must have an explicit, unique and stable property, no mutation or
 * escaped reference at its caller, and each returned property must be a direct
 * Firebase onCall invocation. This proves syntax/lineage only, not runtime
 * identity, authorization, reachability, deployment or provider availability.
 */
function isTopLevelConst(ts, source, declaration, exported) {
  const list = declaration.parent, statement = list?.parent;
  return !!list && ts.isVariableDeclarationList(list) &&
    (list.flags & ts.NodeFlags.Const) !== 0 && !!statement &&
    ts.isVariableStatement(statement) && statement.parent === source &&
    !!statement.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword) === exported &&
    !statement.modifiers?.some(m=>m.kind===ts.SyntaxKind.DeclareKeyword);
}
function identifierUses(ts, node, name) {
  const found=[];
  function visit(n) {
    if (ts.isIdentifier(n) && n.text===name) found.push(n);
    ts.forEachChild(n,visit);
  }
  visit(node);return found;
}
function hasExplicitDynamicBindingAccess(ts, source) {
  const names=new Set(["eval","Function","exports","module"]);
  let found=false;
  function visit(n) {
    if ((ts.isIdentifier(n)||ts.isStringLiteralLike(n)) && names.has(n.text)) found=true;
    if (!found) ts.forEachChild(n,visit);
  }
  visit(source);return found;
}
function bindingNames(ts, node, names) {
  if (ts.isIdentifier(node)) {
    if (names.has(node.text)) return false;
    names.add(node.text);return true;
  }
  if (!ts.isObjectBindingPattern(node) && !ts.isArrayBindingPattern(node)) return false;
  return node.elements.every(e=>ts.isBindingElement(e) && !e.initializer && !e.dotDotDotToken &&
    (!e.propertyName || ts.isIdentifier(e.propertyName)) && bindingNames(ts,e.name,names));
}
function directObjectCallableFactoryProof(ts, source, declaration) {
  if (!source || source.parseDiagnostics?.length || !ts.isFunctionDeclaration(declaration) ||
      declaration.parent!==source || !declaration.name || !declaration.body ||
      hasExplicitDynamicBindingAccess(ts,source) ||
      declaration.asteriskToken || declaration.name.text==="onCall" ||
      declaration.modifiers?.some(m=>[ts.SyntaxKind.AsyncKeyword,ts.SyntaxKind.DefaultKeyword,ts.SyntaxKind.DeclareKeyword].includes(m.kind)) ||
      !declaration.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword) ||
      inspectTopLevelBinding(ts,source,declaration.name.text).bindings!==1 ||
      // Reject any additional executable module statements; imported modules
      // remain outside this syntax-only proof, not a runtime trust claim.
      source.statements.some(s=>s!==declaration && !ts.isImportDeclaration(s)) ||
      identifierUses(ts,source,declaration.name.text).length!==1 ||
      getUniqueNamedImport(ts,source,"onCall")?.moduleSpecifier!=="firebase-functions/v2/https") return null;
  const parameterNames=new Set(["onCall",declaration.name.text]);
  if (declaration.parameters.some(p=>p.initializer || p.dotDotDotToken ||
      !bindingNames(ts,p.name,parameterNames))) return null;
  const statements=declaration.body.statements;
  const ret=statements[statements.length-1];
  if (!ret || !ts.isReturnStatement(ret) || !ret.expression || !ts.isObjectLiteralExpression(ret.expression) ||
      ret.expression.properties.length===0) return null;
  const handlers=new Map();
  // Function declarations do not run before the sole, final return; no local
  // executable assignments, control flow, mutable object, or wrapper allowed.
  for (const local of statements.slice(0,-1)) {
    if (!ts.isFunctionDeclaration(local) || !local.name || !local.body || local.asteriskToken ||
        local.modifiers?.some(m=>m.kind!==ts.SyntaxKind.AsyncKeyword) || parameterNames.has(local.name.text) || handlers.has(local.name.text)) return null;
    handlers.set(local.name.text,local);
  }
  const properties=new Set(), calls=[];
  for (const member of ret.expression.properties) {
    if (!ts.isPropertyAssignment(member) || !ts.isIdentifier(member.name) ||
        member.name.text==="__proto__" || properties.has(member.name.text)) return null;
    const init=member.initializer;
    if (!ts.isCallExpression(init) || init.questionDotToken || !ts.isIdentifier(init.expression) ||
        init.expression.text!=="onCall" || ![1,2].includes(init.arguments.length)) return null;
    const handler=init.arguments[init.arguments.length-1];
    if (!ts.isIdentifier(handler) || !handlers.has(handler.text)) return null;
    if (init.arguments.length===2) {
      const opts=init.arguments[0]; const optionNames=new Set();
      if (!ts.isObjectLiteralExpression(opts)) return null;
      for (const option of opts.properties) {
        if (!ts.isPropertyAssignment(option) || !ts.isIdentifier(option.name) ||
            option.name.text==="__proto__" || optionNames.has(option.name.text) ||
            ![ts.SyntaxKind.TrueKeyword,ts.SyntaxKind.FalseKeyword].includes(option.initializer.kind)) return null;
        optionNames.add(option.name.text);
      }
    }
    properties.add(member.name.text);calls.push(init.expression);
  }
  const uses=identifierUses(ts,source,"onCall");
  const imported=uses.find(n=>ts.isImportSpecifier(n.parent) && n.parent.name===n);
  if (!imported || uses.length!==calls.length+1 || !uses.every(n=>n===imported||calls.includes(n))) return null;
  return [...properties];
}
function objectCallablePropertyImport(ts, source, declaration) {
  if (!source || source.parseDiagnostics?.length || !ts.isVariableDeclaration(declaration) ||
      !ts.isIdentifier(declaration.name) || !isTopLevelConst(ts,source,declaration,true)) return null;
  const init=declaration.initializer;
  if (!init || !ts.isPropertyAccessExpression(init) || init.questionDotToken ||
      !ts.isIdentifier(init.expression) || init.name.text!==declaration.name.text) return null;
  if (hasExplicitDynamicBindingAccess(ts,source)) return null;
  const binding=init.expression.text;
  const declarations=source.statements.flatMap(s=>ts.isVariableStatement(s)?[...s.declarationList.declarations]:[]);
  const matches=declarations.filter(d=>ts.isIdentifier(d.name)&&d.name.text===binding);
  if (matches.length!==1 || inspectTopLevelBinding(ts,source,binding).bindings!==1) return null;
  const object=matches[0],call=object.initializer;
  if (!isTopLevelConst(ts,source,object,false) || object.pos>=declaration.pos || !call || !ts.isCallExpression(call) ||
      call.questionDotToken || !ts.isIdentifier(call.expression)) return null;
  const factory=getUniqueNamedImport(ts,source,call.expression.text);
  if (!factory) return null;
  // The object may only be read via a top-level exported const matching the
  // property name. It cannot be passed, aliased, reassigned, shadowed, written
  // through either access form or destructured; every identifier use is checked.
  const usedProperties=new Set();
  for (const use of identifierUses(ts,source,binding)) {
    if (use===object.name) continue;
    const access=use.parent,owner=access?.parent;
    if (!access || !ts.isPropertyAccessExpression(access) || access.questionDotToken || access.expression!==use ||
        !owner || !ts.isVariableDeclaration(owner) || owner.initializer!==access || !ts.isIdentifier(owner.name) ||
        owner.name.text!==access.name.text || !isTopLevelConst(ts,source,owner,true) || object.pos>=owner.pos ||
        usedProperties.has(access.name.text) || inspectTopLevelBinding(ts,source,owner.name.text).bindings!==1) return null;
    const exportedUses=identifierUses(ts,source,owner.name.text);
    if (exportedUses.length!==2 || !exportedUses.every(n=>n===owner.name||n===access.name)) return null;
    usedProperties.add(access.name.text);
  }
  const uses=identifierUses(ts,source,call.expression.text);
  const imported=uses.find(n=>ts.isImportSpecifier(n.parent)&&n.parent.name===n);
  if (uses.length!==2 || !imported || !uses.includes(call.expression)) return null;
  return {...factory,property:init.name.text,objectBinding:binding};
}

const ENTRY = "functions/src/index.ts";
const KINDS = new Set(["BACKEND_TRIGGER", "EXPORTED_BINDING", "EXPORTED_FUNCTION", "REEXPORT"]);
function buildCallableResolver(rows, sourceFiles = rows.map(r=>r.file)) {
  const actualFiles=new Set(sourceFiles);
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
    if (row.kind === "EXPORTED_BINDING" && row.factoryPropertyImport) {
      const imported=row.factoryPropertyImport;
      // Resolve this proof against all exact source files, even candidates
      // whose exports do not contain the requested name. Ambiguity fails shut.
      const spec=imported.moduleSpecifier;
      if (typeof spec==="string" && (spec.startsWith("./")||spec.startsWith("../"))) {
        const stem=path.normalize(path.join(path.dirname(file),spec));
        if (stem.startsWith("functions/src/") && !/\.[^/]+$/.test(stem)) {
          const extensions=[".ts",".tsx",".js",".jsx",".mjs",".cjs",".mts",".cts",".d.ts",".json",".node"];
          const available=[stem,...extensions.map(e=>stem+e),stem+"/package.json",...extensions.map(e=>stem+"/index"+e)].filter(f=>actualFiles.has(f));
          // Only a direct exact tracked TypeScript module qualifies; no
          // package redirect, runtime extension or directory inference.
          const factoryRows=available.length===1 && available[0]===stem+".ts" ? byFile.get(available[0]+"\0"+imported.sourceSymbol)||[] : [];
          if (factoryRows.length===1 && factoryRows[0].kind==="EXPORTED_FUNCTION" &&
              Array.isArray(factoryRows[0].directObjectCallableFactory) &&
              factoryRows[0].directObjectCallableFactory.includes(imported.property) &&
              imported.property===symbol) {
            const factory=factoryRows[0];
            return [{...location,trigger:"onCall",via:[],factoryProof:{file:factory.file,line:factory.line,symbol:factory.symbol,kind:"DIRECT_NAMED_ONCALL_OBJECT_PROPERTY_FACTORY",property:imported.property,objectBinding:imported.objectBinding}}];
          }
        }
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
module.exports={callableTargets,buildCallableResolver,getUniqueNamedImport,directCallableFactoryProof,directObjectCallableFactoryProof,objectCallablePropertyImport};
