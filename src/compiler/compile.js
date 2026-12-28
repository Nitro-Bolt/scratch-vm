// @ts-check

const {IRGenerator} = require('./irgen');
const IRFolder = require('./irfold');
const {IROptimizer} = require('./iroptimizer');
const JSGenerator = require('./jsgen');
const {bindExecutionTarget} = require('./jsexecute');
const log = require('../util/log');

/**
 * A script or procedure that has been compiled to a live JavaScript factory function.
 */
class CompiledScript {
    /**
     * @param {import("./intermediate").IntermediateScript} script
     * @param {Function} factory From JSGenerator
     * @param {Map<string, CompiledScript>} procedures Compiled procedures by variant
     */
    constructor (script, factory, procedures) {
        this.yields = script.yields;
        this.executableHat = script.executableHat;
        this.factory = factory;
        this.executionTarget = script.executionTarget;
        this.procedures = procedures;
        this.perTargetCache = new WeakMap();
    }

    /**
     * @param {import("../engine/target")} target
     * @returns {Function} The target's function for this script.
     */
    getFunction (target) {
        if (!this.perTargetCache.has(target)) {
            // Factory calls setFunction before getProcedure so mutually recursive procedures can call each other.
            // That also works for self-recursion.
            // We do have a stack overflow risk if a project has 2000+ procedures called by a single script but that's
            // not a realistic scenario.

            /** @param {string} variant */
            const executionTarget = this.executionTarget || target;
            const getProcedure = variant => {
                const script = /** @type {CompiledScript} */ (this.procedures.get(variant));
                return script.getFunction(executionTarget);
            };

            /** @param {Function} fn */
            const setFunction = fn => this.perTargetCache.set(target, this.executionTarget ?
                bindExecutionTarget(fn, executionTarget, this.yields) : fn);

            try {
                this.factory(executionTarget, getProcedure, setFunction);
            } catch (error) {
                this.perTargetCache.delete(target);
                throw error;
            }
        }
        return this.perTargetCache.get(target);
    }
}

/**
 * @param {import("../engine/thread")} thread
 * @returns {CompiledScript|null} null if error.
 */
const compile = thread => {
    try {
        const ir = new IRGenerator(thread).generate();
        const {precisionLimits} = thread.target.runtime.runtimeOptions;
        new IRFolder(ir, {precisionLimits}).fold();
        new IROptimizer(ir).optimize();

        const compiledProcedures = Object.values(ir.procedures).some(script => script.isGlobalProcedure) ?
            new Map() : thread.blockContainer._cache.compiledProcedures;
        /** @param {import("./intermediate").IntermediateScript} script */
        const compileScript = script => {
            const factory = new JSGenerator(script, ir, script.executionTarget || thread.target).compile();
            return new CompiledScript(script, factory, compiledProcedures);
        };

        const entry = compileScript(ir.entry);
        for (const [variant, script] of Object.entries(ir.procedures)) {
            if (!compiledProcedures.has(variant)) {
                compiledProcedures.set(variant, compileScript(script));
            }
        }
        return entry;
    } catch (error) {
        log.error('cannot compile script', thread.target.getName(), error);
        thread.target.runtime.emitCompileError(thread.target, error);
        return null;
    }
};

module.exports = compile;
