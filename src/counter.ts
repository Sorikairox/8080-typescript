interface Registers {
  accumulator: number;
  b: number;
  c: number;
  d: number;
  e: number;
  h: number;
  l: number;
}

interface Flags {
  sign: number;
  zero: number;
  auxiliaryCarry: number;
  parity: number;
  carry: number;
}

type Op = { bytes: number; cycles: number; exec: (cpu: CPU8080) => void };

export class CPU8080 {
  stackPointer = 0;
  programCounter = 0;
  cpuCycle = 0;
  registers: Registers = {
    accumulator: 0,
    b: 0,
    c: 0,
    d: 0,
    e: 0,
    h: 0,
    l: 0,
  };
  flags: Flags =  {
    sign: 0,
    zero: 0,
    auxiliaryCarry: 0,
    parity: 0,
    carry: 0,
  }
  memory: number[] = [];

  // Opcode table will be initialized after class definition
  private static ops: Record<number, Op>;

  // Step: fetch-decode-execute with pre-increment PC model
  step(): void {
    const opcode = this.memory[this.programCounter] & 0xFF;
    // pre-increment PC
    this.programCounter = (this.programCounter + 1) & 0xFFFF;
    const op = (CPU8080.ops || CPU8080.initOps())[opcode];
    if (!op) throw new Error(`Unimplemented opcode ${opcode.toString(16)}`);
    op.exec(this);
    // move remaining bytes-1 and add cycles
    this.programCounter = (this.programCounter + (op.bytes - 1)) & 0xFFFF;
    this.cpuCycle += op.cycles;
  }

  // Keep lxiB as a direct helper used by opcode 0x01 handler. It should read operands at current PC.
  lxiB(): void {
    const low = this.memory[this.programCounter] & 0xFF;
    const high = this.memory[this.programCounter + 1] & 0xFF;
    this.registers.b = high;
    this.registers.c = low;
  }
  // LXI D helper for opcode 0x11
  private lxiD(): void {
    const low = this.memory[this.programCounter] & 0xFF;
    const high = this.memory[this.programCounter + 1] & 0xFF;
    this.registers.d = high;
    this.registers.e = low;
  }
  private lxiH(): void {
    const low = this.memory[this.programCounter] & 0xFF;
    const high = this.memory[this.programCounter + 1] & 0xFF;
    this.registers.h = high;
    this.registers.l = low;
  }

  // Helpers for flags
  private setZSP(val: number) {
    val &= 0xFF;
    this.flags.zero = val === 0 ? 1 : 0;
    this.flags.sign = (val & 0x80) ? 1 : 0;
    // even parity: number of set bits even => parity=1
    let bits = val;
    let count = 0;
    while (bits) { count ^= (bits & 1); bits >>= 1; }
    this.flags.parity = count === 0 ? 1 : 0;
  }
  private setACForINR(oldVal: number) {
    this.flags.auxiliaryCarry = ((oldVal & 0x0F) === 0x0F) ? 1 : 0;
  }
  private setACForDCR(oldVal: number) {
    this.flags.auxiliaryCarry = ((oldVal & 0x0F) === 0x00) ? 1 : 0;
  }
  private memAtHL(): number { return this.addrHL(); }

  // INX rp helper (16-bit increment)
  private inxBC() {
    const bc = ((this.registers.b << 8) | this.registers.c) & 0xFFFF;
    const next = (bc + 1) & 0xFFFF;
    this.registers.b = (next >> 8) & 0xFF;
    this.registers.c = next & 0xFF;
    // INX does not affect flags
  }
  // DCX rp helper (16-bit decrement)
  private dcxBC() {
    const bc = ((this.registers.b << 8) | this.registers.c) & 0xFFFF;
    const next = (bc - 1) & 0xFFFF;
    this.registers.b = (next >> 8) & 0xFF;
    this.registers.c = next & 0xFF;
    // DCX does not affect flags
  }

  // INR/DCR helpers affect Z,S,P,AC but not CY
  private inrB() {
    const old = this.registers.b & 0xFF;
    const res = (old + 1) & 0xFF;
    this.registers.b = res;
    this.setACForINR(old);
    this.setZSP(res);
    // carry flag unchanged
  }
  private dcrB() {
    const old = this.registers.b & 0xFF;
    const res = (old - 1) & 0xFF;
    this.registers.b = res;
    this.setACForDCR(old);
    this.setZSP(res);
    // carry flag unchanged
  }
  private inrC() {
    const old = this.registers.c & 0xFF;
    const res = (old + 1) & 0xFF;
    this.registers.c = res;
    this.setACForINR(old);
    this.setZSP(res);
  }
  private dcrC() {
    const old = this.registers.c & 0xFF;
    const res = (old - 1) & 0xFF;
    this.registers.c = res;
    this.setACForDCR(old);
    this.setZSP(res);
  }
  private inrH() {
    const old = this.registers.h & 0xFF;
    const res = (old + 1) & 0xFF;
    this.registers.h = res;
    this.setACForINR(old);
    this.setZSP(res);
  }
  private dcrH() {
    const old = this.registers.h & 0xFF;
    const res = (old - 1) & 0xFF;
    this.registers.h = res;
    this.setACForDCR(old);
    this.setZSP(res);
  }
  private inrL() {
    const old = this.registers.l & 0xFF;
    const res = (old + 1) & 0xFF;
    this.registers.l = res;
    this.setACForINR(old);
    this.setZSP(res);
  }
  private dcrL() {
    const old = this.registers.l & 0xFF;
    const res = (old - 1) & 0xFF;
    this.registers.l = res;
    this.setACForDCR(old);
    this.setZSP(res);
  }
  private mviH() {
    const val = this.memory[this.programCounter] & 0xFF;
    this.registers.h = val;
  }
  private mviL() {
    const val = this.memory[this.programCounter] & 0xFF;
    this.registers.l = val;
  }

  // MVI B, D8 helper: load next byte into B
  private mviB() {
    const val = this.memory[this.programCounter] & 0xFF;
    this.registers.b = val;
    // flags unchanged
  }
  private mviC() {
    const val = this.memory[this.programCounter] & 0xFF;
    this.registers.c = val;
  }
  private inrD() {
    const old = this.registers.d & 0xFF;
    const res = (old + 1) & 0xFF;
    this.registers.d = res;
    this.setACForINR(old);
    this.setZSP(res);
  }
  private dcrD() {
    const old = this.registers.d & 0xFF;
    const res = (old - 1) & 0xFF;
    this.registers.d = res;
    this.setACForDCR(old);
    this.setZSP(res);
  }
  private inrE() {
    const old = this.registers.e & 0xFF;
    const res = (old + 1) & 0xFF;
    this.registers.e = res;
    this.setACForINR(old);
    this.setZSP(res);
  }
  private dcrE() {
    const old = this.registers.e & 0xFF;
    const res = (old - 1) & 0xFF;
    this.registers.e = res;
    this.setACForDCR(old);
    this.setZSP(res);
  }
  private mviD() {
    const val = this.memory[this.programCounter] & 0xFF;
    this.registers.d = val;
  }
  private mviE() {
    const val = this.memory[this.programCounter] & 0xFF;
    this.registers.e = val;
  }

  // Memory indirect via register pairs
  private addrBC(): number { return ((this.registers.b << 8) | this.registers.c) & 0xFFFF; }
  private addrDE(): number { return ((this.registers.d << 8) | this.registers.e) & 0xFFFF; }
  private inxDE() {
    const de = this.addrDE();
    const next = (de + 1) & 0xFFFF;
    this.registers.d = (next >> 8) & 0xFF;
    this.registers.e = next & 0xFF;
  }
  private dcxDE() {
    const de = this.addrDE();
    const next = (de - 1) & 0xFFFF;
    this.registers.d = (next >> 8) & 0xFF;
    this.registers.e = next & 0xFF;
  }
  private addrHL(): number { return ((this.registers.h << 8) | this.registers.l) & 0xFFFF; }
  private inxHL() {
    const hl = this.addrHL();
    const next = (hl + 1) & 0xFFFF;
    this.registers.h = (next >> 8) & 0xFF;
    this.registers.l = next & 0xFF;
  }
  private dcxHL() {
    const hl = this.addrHL();
    const next = (hl - 1) & 0xFFFF;
    this.registers.h = (next >> 8) & 0xFF;
    this.registers.l = next & 0xFF;
  }

  // STAX/LDAX B and D
  private staxB() {
    const addr = this.addrBC();
    this.memory[addr] = this.registers.accumulator & 0xFF;
  }
  private staxD() {
    const addr = this.addrDE();
    this.memory[addr] = this.registers.accumulator & 0xFF;
  }
  private ldaxB() {
    const addr = this.addrBC();
    this.registers.accumulator = this.memory[addr] & 0xFF;
  }
  private ldaxD() {
    const addr = this.addrDE();
    this.registers.accumulator = this.memory[addr] & 0xFF;
  }
  private shld() {
    const low = this.memory[this.programCounter] & 0xFF;
    const high = this.memory[this.programCounter + 1] & 0xFF;
    const addr = (high << 8) | low;
    this.memory[addr] = this.registers.l & 0xFF;
    this.memory[(addr + 1) & 0xFFFF] = this.registers.h & 0xFF;
  }
  private lhld() {
    const low = this.memory[this.programCounter] & 0xFF;
    const high = this.memory[this.programCounter + 1] & 0xFF;
    const addr = (high << 8) | low;
    this.registers.l = this.memory[addr] & 0xFF;
    this.registers.h = this.memory[(addr + 1) & 0xFFFF] & 0xFF;
  }

  // DAD rp: HL = HL + rp, sets CY
  private dadB() {
    const hl = this.addrHL();
    const bc = this.addrBC();
    const sum = hl + bc;
    const res = sum & 0xFFFF;
    this.registers.h = (res >> 8) & 0xFF;
    this.registers.l = res & 0xFF;
    this.flags.carry = (sum >> 16) & 1;
  }
  private dadD() {
    const hl = this.addrHL();
    const de = this.addrDE();
    const sum = hl + de;
    const res = sum & 0xFFFF;
    this.registers.h = (res >> 8) & 0xFF;
    this.registers.l = res & 0xFF;
    this.flags.carry = (sum >> 16) & 1;
  }

  // Rotate helpers
  private rlc() {
    const a = this.registers.accumulator & 0xFF;
    const msb = (a >> 7) & 1;
    const res = ((a << 1) & 0xFF) | msb;
    this.registers.accumulator = res;
    this.flags.carry = msb;
  }
  private rrc() {
    const a = this.registers.accumulator & 0xFF;
    const lsb = a & 1;
    const res = (a >> 1) | (lsb << 7);
    this.registers.accumulator = res;
    this.flags.carry = lsb;
  }
  private dadH() {
    const hl = this.addrHL();
    const hi = this.addrHL(); // just reuse, DAD H adds HL to itself per 8080? No, DAD H: HL = HL + HL (H pair). We'll compute rp=HL.
    const sum = hl + hi;
    const res = sum & 0xFFFF;
    this.registers.h = (res >> 8) & 0xFF;
    this.registers.l = res & 0xFF;
    this.flags.carry = (sum >> 16) & 1;
  }
  private ral() {
    const a = this.registers.accumulator & 0xFF;
    const oldCY = this.flags.carry & 1;
    const msb = (a >> 7) & 1;
    const res = ((a << 1) & 0xFF) | oldCY;
    this.registers.accumulator = res;
    this.flags.carry = msb;
  }
  private rar() {
    const a = this.registers.accumulator & 0xFF;
    const oldCY = this.flags.carry & 1;
    const lsb = a & 1;
    const res = (a >> 1) | (oldCY << 7);
    this.registers.accumulator = res;
    this.flags.carry = lsb;
  }
  private cma() {
    this.registers.accumulator = (~this.registers.accumulator) & 0xFF;
    // flags unaffected
  }
  private inrA() {
    const old = this.registers.accumulator & 0xFF;
    const res = (old + 1) & 0xFF;
    this.registers.accumulator = res;
    this.setACForINR(old);
    this.setZSP(res);
  }
  private dcrA() {
    const old = this.registers.accumulator & 0xFF;
    const res = (old - 1) & 0xFF;
    this.registers.accumulator = res;
    this.setACForDCR(old);
    this.setZSP(res);
  }
  private mviA() {
    const val = this.memory[this.programCounter] & 0xFF;
    this.registers.accumulator = val;
  }
  private inxSP() {
    this.stackPointer = (this.stackPointer + 1) & 0xFFFF;
  }
  private dcxSP() {
    this.stackPointer = (this.stackPointer - 1) & 0xFFFF;
  }
  private lxiSP() {
    const low = this.memory[this.programCounter] & 0xFF;
    const high = this.memory[this.programCounter + 1] & 0xFF;
    this.stackPointer = ((high << 8) | low) & 0xFFFF;
  }
  private dadSP() {
    const hl = this.addrHL();
    const sp = this.stackPointer & 0xFFFF;
    const sum = hl + sp;
    const res = sum & 0xFFFF;
    this.registers.h = (res >> 8) & 0xFF;
    this.registers.l = res & 0xFF;
    this.flags.carry = (sum >> 16) & 1;
  }
  private inrM() {
    const addr = this.memAtHL();
    const old = this.memory[addr] & 0xFF;
    const res = (old + 1) & 0xFF;
    this.memory[addr] = res;
    this.setACForINR(old);
    this.setZSP(res);
  }
  private dcrM() {
    const addr = this.memAtHL();
    const old = this.memory[addr] & 0xFF;
    const res = (old - 1) & 0xFF;
    this.memory[addr] = res;
    this.setACForDCR(old);
    this.setZSP(res);
  }
  private mviM() {
    const addr = this.memAtHL();
    const val = this.memory[this.programCounter] & 0xFF;
    this.memory[addr] = val;
  }
  private stc() { this.flags.carry = 1; }
  private cmc() { this.flags.carry = this.flags.carry ? 0 : 1; }
  private sta() {
    const low = this.memory[this.programCounter] & 0xFF;
    const high = this.memory[this.programCounter + 1] & 0xFF;
    const addr = (high << 8) | low;
    this.memory[addr] = this.registers.accumulator & 0xFF;
  }
  private lda() {
    const low = this.memory[this.programCounter] & 0xFF;
    const high = this.memory[this.programCounter + 1] & 0xFF;
    const addr = (high << 8) | low;
    this.registers.accumulator = this.memory[addr] & 0xFF;
  }

  // MOV helpers
  private mov_reg_to_reg(dst: 'b'|'c'|'d'|'e'|'h'|'l'|'accumulator', src: 'b'|'c'|'d'|'e'|'h'|'l'|'accumulator') {
    // writing to memory is not here
    (this.registers as any)[dst] = (this.registers as any)[src] & 0xFF;
  }
  private movMFromReg(src: 'b'|'c'|'d'|'e'|'h'|'l'|'accumulator') {
    const addr = this.addrHL();
    this.memory[addr] = (this.registers as any)[src] & 0xFF;
  }
  private movRegFromM(dst: 'b'|'c'|'d'|'e'|'h'|'l'|'accumulator') {
    const addr = this.addrHL();
    (this.registers as any)[dst] = this.memory[addr] & 0xFF;
  }

  // initializer for opcode table
  private static initOps(): Record<number, Op> {
    CPU8080.ops = {
      0x01: { bytes: 3, cycles: 10, exec: (cpu) => cpu.lxiB() },
      0x02: { bytes: 1, cycles: 7, exec: (cpu) => cpu.staxB() }, // STAX B
      0x03: { bytes: 1, cycles: 5, exec: (cpu) => cpu.inxBC() }, // INX B
      0x04: { bytes: 1, cycles: 5, exec: (cpu) => cpu.inrB() }, // INR B
      0x05: { bytes: 1, cycles: 5, exec: (cpu) => cpu.dcrB() }, // DCR B
      0x06: { bytes: 2, cycles: 7, exec: (cpu) => cpu.mviB() }, // MVI B, D8
      0x07: { bytes: 1, cycles: 4, exec: (cpu) => cpu.rlc() }, // RLC
      0x09: { bytes: 1, cycles: 10, exec: (cpu) => cpu.dadB() }, // DAD B
      0x0a: { bytes: 1, cycles: 7, exec: (cpu) => cpu.ldaxB() }, // LDAX B
      0x0b: { bytes: 1, cycles: 5, exec: (cpu) => cpu.dcxBC() }, // DCX B
      0x0c: { bytes: 1, cycles: 5, exec: (cpu) => cpu.inrC() }, // INR C
      0x0d: { bytes: 1, cycles: 5, exec: (cpu) => cpu.dcrC() }, // DCR C
      0x0e: { bytes: 2, cycles: 7, exec: (cpu) => cpu.mviC() }, // MVI C, D8
      0x0f: { bytes: 1, cycles: 4, exec: (cpu) => cpu.rrc() }, // RRC
      0x11: { bytes: 3, cycles: 10, exec: (cpu) => cpu.lxiD() }, // LXI D
      0x12: { bytes: 1, cycles: 7, exec: (cpu) => cpu.staxD() }, // STAX D
      0x13: { bytes: 1, cycles: 5, exec: (cpu) => cpu.inxDE() }, // INX D
      0x14: { bytes: 1, cycles: 5, exec: (cpu) => cpu.inrD() }, // INR D
      0x15: { bytes: 1, cycles: 5, exec: (cpu) => cpu.dcrD() }, // DCR D
      0x16: { bytes: 2, cycles: 7, exec: (cpu) => cpu.mviD() }, // MVI D, D8
      0x17: { bytes: 1, cycles: 4, exec: (cpu) => cpu.ral() }, // RAL
      0x19: { bytes: 1, cycles: 10, exec: (cpu) => cpu.dadD() }, // DAD D
      0x1a: { bytes: 1, cycles: 7, exec: (cpu) => cpu.ldaxD() }, // LDAX D
      0x1b: { bytes: 1, cycles: 5, exec: (cpu) => cpu.dcxDE() }, // DCX D
      0x1c: { bytes: 1, cycles: 5, exec: (cpu) => cpu.inrE() }, // INR E
      0x1d: { bytes: 1, cycles: 5, exec: (cpu) => cpu.dcrE() }, // DCR E
      0x1e: { bytes: 2, cycles: 7, exec: (cpu) => cpu.mviE() }, // MVI E, D8
      0x1f: { bytes: 1, cycles: 4, exec: (cpu) => cpu.rar() }, // RAR
      0x21: { bytes: 3, cycles: 10, exec: (cpu) => cpu.lxiH() }, // LXI H,D16
      0x22: { bytes: 3, cycles: 16, exec: (cpu) => cpu.shld() }, // SHLD adr
      0x23: { bytes: 1, cycles: 5, exec: (cpu) => cpu.inxHL() }, // INX H (HL++)
      0x24: { bytes: 1, cycles: 5, exec: (cpu) => cpu.inrH() }, // INR H
      0x25: { bytes: 1, cycles: 5, exec: (cpu) => cpu.dcrH() }, // DCR H
      0x26: { bytes: 2, cycles: 7, exec: (cpu) => cpu.mviH() }, // MVI H,D8
      0x29: { bytes: 1, cycles: 10, exec: (cpu) => cpu.dadH() }, // DAD H
      0x2a: { bytes: 3, cycles: 16, exec: (cpu) => cpu.lhld() }, // LHLD adr
      0x2b: { bytes: 1, cycles: 5, exec: (cpu) => cpu.dcxHL() }, // DCX H (HL--)
      0x2c: { bytes: 1, cycles: 5, exec: (cpu) => cpu.inrL() }, // INR L
      0x2d: { bytes: 1, cycles: 5, exec: (cpu) => cpu.dcrL() }, // DCR L
      0x2e: { bytes: 2, cycles: 7, exec: (cpu) => cpu.mviL() }, // MVI L,D8
      0x2f: { bytes: 1, cycles: 4, exec: (cpu) => cpu.cma() }, // CMA
      0x31: { bytes: 3, cycles: 10, exec: (cpu) => cpu.lxiSP() }, // LXI SP
      0x32: { bytes: 3, cycles: 13, exec: (cpu) => cpu.sta() }, // STA adr
      0x33: { bytes: 1, cycles: 5, exec: (cpu) => cpu.inxSP() }, // INX SP
      0x34: { bytes: 1, cycles: 10, exec: (cpu) => cpu.inrM() }, // INR M
      0x35: { bytes: 1, cycles: 10, exec: (cpu) => cpu.dcrM() }, // DCR M
      0x36: { bytes: 2, cycles: 10, exec: (cpu) => cpu.mviM() }, // MVI M,D8
      0x37: { bytes: 1, cycles: 4, exec: (cpu) => cpu.stc() }, // STC
      0x39: { bytes: 1, cycles: 10, exec: (cpu) => cpu.dadSP() }, // DAD SP
      0x3a: { bytes: 3, cycles: 13, exec: (cpu) => cpu.lda() }, // LDA adr
      0x3b: { bytes: 1, cycles: 5, exec: (cpu) => cpu.dcxSP() }, // DCX SP
      0x3c: { bytes: 1, cycles: 5, exec: (cpu) => cpu.inrA() }, // INR A
      0x3d: { bytes: 1, cycles: 5, exec: (cpu) => cpu.dcrA() }, // DCR A
      0x3e: { bytes: 2, cycles: 7, exec: (cpu) => cpu.mviA() }, // MVI A,D8
      0x3f: { bytes: 1, cycles: 4, exec: (cpu) => cpu.cmc() }, // CMC

      // MOV block (0x40–0x7F): all register and memory moves (non-IO, non-special)
      // MOV r1,r2 (r in B,C,D,E,H,L,A) => 5 cycles
      0x40: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('b','b') },
      0x41: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('b','c') },
      0x42: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('b','d') },
      0x43: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('b','e') },
      0x44: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('b','h') },
      0x45: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('b','l') },
      0x47: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('b','accumulator') },
      0x48: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('c','b') },
      0x49: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('c','c') },
      0x4a: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('c','d') },
      0x4b: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('c','e') },
      0x4c: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('c','h') },
      0x4d: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('c','l') },
      0x4f: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('c','accumulator') },
      0x50: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('d','b') },
      0x51: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('d','c') },
      0x52: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('d','d') },
      0x53: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('d','e') },
      0x54: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('d','h') },
      0x55: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('d','l') },
      0x57: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('d','accumulator') },
      0x58: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('e','b') },
      0x59: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('e','c') },
      0x5a: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('e','d') },
      0x5b: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('e','e') },
      0x5c: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('e','h') },
      0x5d: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('e','l') },
      0x5f: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('e','accumulator') },
      0x60: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('h','b') },
      0x61: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('h','c') },
      0x62: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('h','d') },
      0x63: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('h','e') },
      0x64: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('h','h') },
      0x65: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('h','l') },
      0x67: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('h','accumulator') },
      0x68: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('l','b') },
      0x69: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('l','c') },
      0x6a: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('l','d') },
      0x6b: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('l','e') },
      0x6c: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('l','h') },
      0x6d: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('l','l') },
      0x6f: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('l','accumulator') },
      0x78: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('accumulator','b') },
      0x79: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('accumulator','c') },
      0x7a: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('accumulator','d') },
      0x7b: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('accumulator','e') },
      0x7c: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('accumulator','h') },
      0x7d: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('accumulator','l') },
      0x7f: { bytes: 1, cycles: 5, exec: (cpu) => cpu.mov_reg_to_reg('accumulator','accumulator') },

      // MOV r,M and MOV M,r => 7 cycles
      0x46: { bytes: 1, cycles: 7, exec: (cpu) => cpu.movRegFromM('b') },
      0x4e: { bytes: 1, cycles: 7, exec: (cpu) => cpu.movRegFromM('c') },
      0x56: { bytes: 1, cycles: 7, exec: (cpu) => cpu.movRegFromM('d') },
      0x5e: { bytes: 1, cycles: 7, exec: (cpu) => cpu.movRegFromM('e') },
      0x66: { bytes: 1, cycles: 7, exec: (cpu) => cpu.movRegFromM('h') },
      0x6e: { bytes: 1, cycles: 7, exec: (cpu) => cpu.movRegFromM('l') },
      0x70: { bytes: 1, cycles: 7, exec: (cpu) => cpu.movMFromReg('b') },
      0x71: { bytes: 1, cycles: 7, exec: (cpu) => cpu.movMFromReg('c') },
      0x72: { bytes: 1, cycles: 7, exec: (cpu) => cpu.movMFromReg('d') },
      0x73: { bytes: 1, cycles: 7, exec: (cpu) => cpu.movMFromReg('e') },
      0x74: { bytes: 1, cycles: 7, exec: (cpu) => cpu.movMFromReg('h') },
      0x75: { bytes: 1, cycles: 7, exec: (cpu) => cpu.movMFromReg('l') },
      0x77: { bytes: 1, cycles: 7, exec: (cpu) => cpu.movMFromReg('accumulator') },
      0x7e: { bytes: 1, cycles: 7, exec: (cpu) => cpu.movRegFromM('accumulator') }
    };
    return CPU8080.ops;
  }
}