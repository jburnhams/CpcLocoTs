import { describe, it, expect } from 'vitest';
import { Engine, Runtime, BasicSession, Debugger, Model, CpcVm } from '../../src/index';

describe('Library Exports', () => {
  it('should export core classes', () => {
    expect(Engine).toBeDefined();
    expect(Runtime).toBeDefined();
    expect(BasicSession).toBeDefined();
    expect(Debugger).toBeDefined();
    expect(Model).toBeDefined();
    expect(CpcVm).toBeDefined();
  });
});
