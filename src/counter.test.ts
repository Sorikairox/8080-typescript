import { describe, it, expect, beforeEach } from 'vitest';
import { CPU8080 } from './counter'

// Note: In 8080 encoding, immediate 16-bit values are stored little-endian in memory:
// low byte at PC+1, high byte at PC+2. The instruction here only loads into B (high) and C (low);
// and advances PC by 3 and consumes 10 cycles during execution.
const cpu = new CPU8080()

describe('CPU8080 lxiB via step()', () => {
  beforeEach(() => {
    cpu.memory = new Array(0x100).fill(0)
    cpu.programCounter = 0x10
    cpu.cpuCycle = 0;
    cpu.memory[cpu.programCounter] = 0x01 // LXI B opcode 0x01
    cpu.memory[cpu.programCounter + 1] = 0x34 // low byte
    cpu.memory[cpu.programCounter + 2] = 0x12 // high byte
  })
  it('loads immediate 16-bit value into B (high) and C (low) and updates PC/cycles', () => {
    cpu.step()
    expect(cpu.registers.b).toBe(0x12)
    expect(cpu.registers.c).toBe(0x34)
    expect(cpu.programCounter).toEqual(0x10 + 3)
    expect(cpu.cpuCycle).toEqual(10)
  })
})

describe('CPU8080 basic ops', () => {
  it('MVI B,D8 loads immediate and updates PC/cycles', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x00;
    cpu.cpuCycle = 0;
    cpu.memory[0x00] = 0x06; // MVI B
    cpu.memory[0x01] = 0xAB;
    cpu.step();
    expect(cpu.registers.b).toBe(0xAB);
    expect(cpu.programCounter).toBe(0x00 + 2);
    expect(cpu.cpuCycle).toBe(7);
  });

  it('INR B increments and sets Z,S,P,AC appropriately; PC/cycles updated', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x10;
    cpu.memory[0x10] = 0x04; // INR B
    cpu.registers.b = 0x0F; // will set AC
    cpu.step();
    expect(cpu.registers.b).toBe(0x10);
    expect(cpu.flags.auxiliaryCarry).toBe(1);
    expect(cpu.flags.zero).toBe(0);
    expect(cpu.flags.sign).toBe(0);
    expect(cpu.programCounter).toBe(0x10 + 1);
    expect(cpu.cpuCycle).toBe(5);
  });

  it('DCR B decrements and sets Z,S,P,AC appropriately; PC/cycles updated', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x20;
    cpu.memory[0x20] = 0x05; // DCR B
    cpu.registers.b = 0x10; // lower nibble 0x0 -> AC set
    cpu.step();
    expect(cpu.registers.b).toBe(0x0F);
    expect(cpu.flags.auxiliaryCarry).toBe(1);
    expect(cpu.programCounter).toBe(0x20 + 1);
    expect(cpu.cpuCycle).toBe(5);
  });

  it('INX B increments BC pair and updates PC/cycles', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x30;
    cpu.memory[0x30] = 0x03; // INX B
    cpu.registers.b = 0x12;
    cpu.registers.c = 0xFF;
    cpu.step();
    expect(cpu.registers.b).toBe(0x13);
    expect(cpu.registers.c).toBe(0x00);
    expect(cpu.programCounter).toBe(0x30 + 1);
    expect(cpu.cpuCycle).toBe(5);
  });
});

describe('CPU8080 more register-pair, memory and immediate ops', () => {
  it('LXI SP loads SP; INX/DCX SP update SP', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    // LXI SP,0x1234
    cpu.programCounter = 0x00;
    cpu.memory[0x00] = 0x31;
    cpu.memory[0x01] = 0x34; // low
    cpu.memory[0x02] = 0x12; // high
    cpu.step();
    expect(cpu.stackPointer).toBe(0x1234);
    expect(cpu.programCounter).toBe(0x00 + 3);
    expect(cpu.cpuCycle).toBe(10);
    // INX SP
    cpu.programCounter = 0x10;
    cpu.cpuCycle = 0;
    cpu.memory[0x10] = 0x33;
    cpu.step();
    expect(cpu.stackPointer).toBe(0x1235);
    expect(cpu.programCounter).toBe(0x10 + 1);
    expect(cpu.cpuCycle).toBe(5);
    // DCX SP
    cpu.programCounter = 0x11;
    cpu.cpuCycle = 0;
    cpu.memory[0x11] = 0x3b;
    cpu.step();
    expect(cpu.stackPointer).toBe(0x1234);
    expect(cpu.programCounter).toBe(0x11 + 1);
    expect(cpu.cpuCycle).toBe(5);
  });
  it('STA and LDA direct addressing', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x10000).fill(0);
    // STA 0x4000
    cpu.programCounter = 0x20;
    cpu.memory[0x20] = 0x32;
    cpu.memory[0x21] = 0x00; // low
    cpu.memory[0x22] = 0x40; // high
    cpu.registers.accumulator = 0x7E;
    cpu.step();
    expect(cpu.memory[0x4000]).toBe(0x7E);
    expect(cpu.programCounter).toBe(0x20 + 3);
    expect(cpu.cpuCycle).toBe(13);
    // LDA 0x4000
    cpu.programCounter = 0x30;
    cpu.cpuCycle = 0;
    cpu.memory[0x30] = 0x3a;
    cpu.memory[0x31] = 0x00;
    cpu.memory[0x32] = 0x40;
    cpu.step();
    expect(cpu.registers.accumulator).toBe(0x7E);
    expect(cpu.programCounter).toBe(0x30 + 3);
    expect(cpu.cpuCycle).toBe(13);
  });
  it('INR/DCR/MVI M via (HL)', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x10000).fill(0);
    cpu.registers.h = 0x20;
    cpu.registers.l = 0x10;
    const addr = 0x2010;
    cpu.programCounter = 0x40;
    // MVI M,0x22
    cpu.memory[0x40] = 0x36;
    cpu.memory[0x41] = 0x22;
    cpu.step();
    expect(cpu.memory[addr]).toBe(0x22);
    expect(cpu.programCounter).toBe(0x40 + 2);
    expect(cpu.cpuCycle).toBe(10);
    // INR M
    cpu.programCounter = 0x42;
    cpu.cpuCycle = 0;
    cpu.memory[0x42] = 0x34;
    cpu.step();
    expect(cpu.memory[addr]).toBe(0x23);
    expect(cpu.flags.zero).toBe(0);
    expect(cpu.programCounter).toBe(0x42 + 1);
    expect(cpu.cpuCycle).toBe(10);
    // DCR M
    cpu.programCounter = 0x43;
    cpu.cpuCycle = 0;
    cpu.memory[0x43] = 0x35;
    cpu.step();
    expect(cpu.memory[addr]).toBe(0x22);
    expect(cpu.programCounter).toBe(0x43 + 1);
    expect(cpu.cpuCycle).toBe(10);
  });
  it('STC sets carry; CMC toggles carry; INR/DCR/MVI A affect A', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    // STC
    cpu.programCounter = 0x50;
    cpu.memory[0x50] = 0x37;
    cpu.flags.carry = 0;
    cpu.step();
    expect(cpu.flags.carry).toBe(1);
    expect(cpu.programCounter).toBe(0x50 + 1);
    expect(cpu.cpuCycle).toBe(4);
    // CMC
    cpu.programCounter = 0x51;
    cpu.cpuCycle = 0;
    cpu.memory[0x51] = 0x3f;
    cpu.step();
    expect(cpu.flags.carry).toBe(0);
    expect(cpu.programCounter).toBe(0x51 + 1);
    expect(cpu.cpuCycle).toBe(4);
    // MVI A
    cpu.programCounter = 0x52;
    cpu.cpuCycle = 0;
    cpu.memory[0x52] = 0x3e;
    cpu.memory[0x53] = 0x10;
    cpu.step();
    expect(cpu.registers.accumulator).toBe(0x10);
    expect(cpu.programCounter).toBe(0x52 + 2);
    expect(cpu.cpuCycle).toBe(7);
    // INR A
    cpu.programCounter = 0x54;
    cpu.cpuCycle = 0;
    cpu.memory[0x54] = 0x3c;
    cpu.step();
    expect(cpu.registers.accumulator).toBe(0x11);
    expect(cpu.programCounter).toBe(0x54 + 1);
    expect(cpu.cpuCycle).toBe(5);
    // DCR A
    cpu.programCounter = 0x55;
    cpu.cpuCycle = 0;
    cpu.memory[0x55] = 0x3d;
    cpu.step();
    expect(cpu.registers.accumulator).toBe(0x10);
    expect(cpu.programCounter).toBe(0x55 + 1);
    expect(cpu.cpuCycle).toBe(5);
  });
  it('LXI D loads immediate into D(high)/E(low) and updates PC/cycles', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x60;
    cpu.memory[0x60] = 0x11; // LXI D
    cpu.memory[0x61] = 0x78; // low
    cpu.memory[0x62] = 0x56; // high
    cpu.step();
    expect(cpu.registers.d).toBe(0x56);
    expect(cpu.registers.e).toBe(0x78);
    expect(cpu.programCounter).toBe(0x60 + 3);
    expect(cpu.cpuCycle).toBe(10);
  });

  it('DCX B decrements BC and updates PC/cycles', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x70;
    cpu.memory[0x70] = 0x0b; // DCX B
    cpu.registers.b = 0x12;
    cpu.registers.c = 0x00;
    cpu.step();
    expect(cpu.registers.b).toBe(0x11);
    expect(cpu.registers.c).toBe(0xFF);
    expect(cpu.programCounter).toBe(0x70 + 1);
    expect(cpu.cpuCycle).toBe(5);
  });

  it('INR C increments and sets flags; PC/cycles updated', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x80;
    cpu.memory[0x80] = 0x0c; // INR C
    cpu.registers.c = 0xFF; // roll to 0
    cpu.step();
    expect(cpu.registers.c).toBe(0x00);
    expect(cpu.flags.zero).toBe(1);
    expect(cpu.flags.sign).toBe(0);
    expect(cpu.programCounter).toBe(0x80 + 1);
    expect(cpu.cpuCycle).toBe(5);
  });

  it('DCR C decrements and sets AC when low nibble borrows; PC/cycles updated', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x90;
    cpu.memory[0x90] = 0x0d; // DCR C
    cpu.registers.c = 0x10;
    cpu.step();
    expect(cpu.registers.c).toBe(0x0F);
    expect(cpu.flags.auxiliaryCarry).toBe(1);
    expect(cpu.programCounter).toBe(0x90 + 1);
    expect(cpu.cpuCycle).toBe(5);
  });

  it('MVI C loads immediate and updates PC/cycles', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0xA0;
    cpu.memory[0xA0] = 0x0e; // MVI C
    cpu.memory[0xA1] = 0x7B;
    cpu.step();
    expect(cpu.registers.c).toBe(0x7B);
    expect(cpu.programCounter).toBe(0xA0 + 2);
    expect(cpu.cpuCycle).toBe(7);
  });
  it('STAX B stores A into memory at (BC) and updates PC/cycles', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x200).fill(0);
    cpu.programCounter = 0xB0;
    cpu.memory[0xB0] = 0x02; // STAX B
    cpu.registers.b = 0x01;
    cpu.registers.c = 0x23; // address 0x0123
    cpu.registers.accumulator = 0x9A;
    cpu.step();
    expect(cpu.memory[0x0123]).toBe(0x9A);
    expect(cpu.programCounter).toBe(0xB0 + 1);
    expect(cpu.cpuCycle).toBe(7);
  });

  it('LDAX B loads A from memory at (BC) and updates PC/cycles', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x200).fill(0);
    cpu.programCounter = 0xC0;
    cpu.memory[0xC0] = 0x0a; // LDAX B
    cpu.registers.b = 0x01;
    cpu.registers.c = 0x23; // address 0x0123
    cpu.memory[0x0123] = 0x55;
    cpu.step();
    expect(cpu.registers.accumulator).toBe(0x55);
    expect(cpu.programCounter).toBe(0xC0 + 1);
    expect(cpu.cpuCycle).toBe(7);
  });

  it('DAD B adds BC to HL, sets CY on carry-out, and updates PC/cycles', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0xD0;
    cpu.memory[0xD0] = 0x09; // DAD B
    cpu.registers.h = 0xFF;
    cpu.registers.l = 0xFF;
    cpu.registers.b = 0x00;
    cpu.registers.c = 0x01; // add 1 => 0x0000 with carry
    cpu.step();
    expect(cpu.registers.h).toBe(0x00);
    expect(cpu.registers.l).toBe(0x00);
    expect(cpu.flags.carry).toBe(1);
    expect(cpu.programCounter).toBe(0xD0 + 1);
    expect(cpu.cpuCycle).toBe(10);
  });
});

describe('CPU8080 HL pair, memory direct, and CMA', () => {
  it('LXI H loads H/L', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x10;
    cpu.memory[0x10] = 0x21;
    cpu.memory[0x11] = 0x34; // low
    cpu.memory[0x12] = 0x12; // high
    cpu.step();
    expect(cpu.registers.h).toBe(0x12);
    expect(cpu.registers.l).toBe(0x34);
    expect(cpu.programCounter).toBe(0x10 + 3);
    expect(cpu.cpuCycle).toBe(10);
  });
  it('INX H increments HL; DCX H decrements HL', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x20;
    cpu.memory[0x20] = 0x23; // INX H
    cpu.registers.h = 0x00;
    cpu.registers.l = 0xFF;
    cpu.step();
    expect(cpu.registers.h).toBe(0x01);
    expect(cpu.registers.l).toBe(0x00);
    expect(cpu.programCounter).toBe(0x20 + 1);
    expect(cpu.cpuCycle).toBe(5);

    cpu.programCounter = 0x21;
    cpu.cpuCycle = 0;
    cpu.memory[0x21] = 0x2b; // DCX H
    cpu.step();
    expect(cpu.registers.h).toBe(0x00);
    expect(cpu.registers.l).toBe(0xFF);
    expect(cpu.programCounter).toBe(0x21 + 1);
    expect(cpu.cpuCycle).toBe(5);
  });
  it('INR/DCR H and MVI H', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x30;
    cpu.memory[0x30] = 0x24; // INR H
    cpu.registers.h = 0x0F;
    cpu.step();
    expect(cpu.registers.h).toBe(0x10);
    expect(cpu.flags.auxiliaryCarry).toBe(1);
    cpu.programCounter = 0x31;
    cpu.cpuCycle = 0;
    cpu.memory[0x31] = 0x25; // DCR H
    cpu.step();
    expect(cpu.registers.h).toBe(0x0F);
    expect(cpu.flags.auxiliaryCarry).toBe(1);
    cpu.programCounter = 0x32;
    cpu.cpuCycle = 0;
    cpu.memory[0x32] = 0x26; // MVI H
    cpu.memory[0x33] = 0x77;
    cpu.step();
    expect(cpu.registers.h).toBe(0x77);
    expect(cpu.programCounter).toBe(0x32 + 2);
    expect(cpu.cpuCycle).toBe(7);
  });
  it('DAD H adds HL to itself; LHLD/SHLD transfer memory', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x10000).fill(0);
    // DAD H
    cpu.programCounter = 0x40;
    cpu.memory[0x40] = 0x29; // DAD H
    cpu.registers.h = 0x00;
    cpu.registers.l = 0x02;
    cpu.step();
    expect(cpu.registers.h).toBe(0x00);
    expect(cpu.registers.l).toBe(0x04);
    expect(cpu.flags.carry).toBe(0);
    expect(cpu.programCounter).toBe(0x40 + 1);
    expect(cpu.cpuCycle).toBe(10);
    // SHLD 0x2000
    cpu.programCounter = 0x41;
    cpu.cpuCycle = 0;
    cpu.memory[0x41] = 0x22; // SHLD
    cpu.memory[0x42] = 0x00; // low
    cpu.memory[0x43] = 0x20; // high
    cpu.step();
    expect(cpu.memory[0x2000]).toBe(cpu.registers.l);
    expect(cpu.memory[0x2001]).toBe(cpu.registers.h);
    expect(cpu.programCounter).toBe(0x41 + 3);
    expect(cpu.cpuCycle).toBe(16);
    // LHLD 0x2002 into L/H
    cpu.memory[0x44] = 0x2a; // LHLD
    cpu.memory[0x45] = 0x02;
    cpu.memory[0x46] = 0x20;
    cpu.memory[0x2002] = 0xAA;
    cpu.memory[0x2003] = 0xBB;
    cpu.programCounter = 0x44;
    cpu.cpuCycle = 0;
    cpu.step();
    expect(cpu.registers.l).toBe(0xAA);
    expect(cpu.registers.h).toBe(0xBB);
    expect(cpu.programCounter).toBe(0x44 + 3);
    expect(cpu.cpuCycle).toBe(16);
  });
  it('INR/DCR L and MVI L; CMA flips A', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x50;
    cpu.memory[0x50] = 0x2c; // INR L
    cpu.registers.l = 0xFF;
    cpu.step();
    expect(cpu.registers.l).toBe(0x00);
    expect(cpu.flags.zero).toBe(1);
    cpu.programCounter = 0x51;
    cpu.cpuCycle = 0;
    cpu.memory[0x51] = 0x2d; // DCR L
    cpu.registers.l = 0x10;
    cpu.step();
    expect(cpu.registers.l).toBe(0x0F);
    expect(cpu.flags.auxiliaryCarry).toBe(1);
    cpu.programCounter = 0x52;
    cpu.cpuCycle = 0;
    cpu.memory[0x52] = 0x2e; // MVI L
    cpu.memory[0x53] = 0x5C;
    cpu.step();
    expect(cpu.registers.l).toBe(0x5C);
    expect(cpu.programCounter).toBe(0x52 + 2);
    expect(cpu.cpuCycle).toBe(7);
    // CMA
    cpu.programCounter = 0x54;
    cpu.cpuCycle = 0;
    cpu.registers.accumulator = 0x55;
    cpu.memory[0x54] = 0x2f; // CMA
    cpu.step();
    expect(cpu.registers.accumulator).toBe(0xAA);
    expect(cpu.programCounter).toBe(0x54 + 1);
    expect(cpu.cpuCycle).toBe(4);
  });
});

describe('CPU8080 DE pair and rotations through carry', () => {
  it('STAX D stores A into memory at (DE) and updates PC/cycles', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x400).fill(0);
    cpu.programCounter = 0x20;
    cpu.memory[0x20] = 0x12; // STAX D
    cpu.registers.d = 0x03;
    cpu.registers.e = 0x21; // addr 0x0321
    cpu.registers.accumulator = 0xEE;
    cpu.step();
    expect(cpu.memory[0x0321]).toBe(0xEE);
    expect(cpu.programCounter).toBe(0x20 + 1);
    expect(cpu.cpuCycle).toBe(7);
  });

  it('LDAX D loads A from (DE)', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x400).fill(0);
    cpu.programCounter = 0x21;
    cpu.memory[0x21] = 0x1a; // LDAX D
    cpu.registers.d = 0x00;
    cpu.registers.e = 0xFF; // 0x00FF
    cpu.memory[0x00FF] = 0x99;
    cpu.step();
    expect(cpu.registers.accumulator).toBe(0x99);
    expect(cpu.programCounter).toBe(0x21 + 1);
    expect(cpu.cpuCycle).toBe(7);
  });

  it('INX D increments DE', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x22;
    cpu.memory[0x22] = 0x13;
    cpu.registers.d = 0x12;
    cpu.registers.e = 0xFF;
    cpu.step();
    expect(cpu.registers.d).toBe(0x13);
    expect(cpu.registers.e).toBe(0x00);
    expect(cpu.programCounter).toBe(0x22 + 1);
    expect(cpu.cpuCycle).toBe(5);
  });

  it('DCX D decrements DE', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x23;
    cpu.memory[0x23] = 0x1b;
    cpu.registers.d = 0x12;
    cpu.registers.e = 0x00;
    cpu.step();
    expect(cpu.registers.d).toBe(0x11);
    expect(cpu.registers.e).toBe(0xFF);
    expect(cpu.programCounter).toBe(0x23 + 1);
    expect(cpu.cpuCycle).toBe(5);
  });

  it('INR D increments and sets flags', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x24;
    cpu.memory[0x24] = 0x14;
    cpu.registers.d = 0x0F;
    cpu.step();
    expect(cpu.registers.d).toBe(0x10);
    expect(cpu.flags.auxiliaryCarry).toBe(1);
    expect(cpu.programCounter).toBe(0x24 + 1);
    expect(cpu.cpuCycle).toBe(5);
  });

  it('DCR D decrements and sets flags', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x25;
    cpu.memory[0x25] = 0x15;
    cpu.registers.d = 0x10;
    cpu.step();
    expect(cpu.registers.d).toBe(0x0F);
    expect(cpu.flags.auxiliaryCarry).toBe(1);
    expect(cpu.programCounter).toBe(0x25 + 1);
    expect(cpu.cpuCycle).toBe(5);
  });

  it('MVI D loads immediate', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x26;
    cpu.memory[0x26] = 0x16;
    cpu.memory[0x27] = 0xAA;
    cpu.step();
    expect(cpu.registers.d).toBe(0xAA);
    expect(cpu.programCounter).toBe(0x26 + 2);
    expect(cpu.cpuCycle).toBe(7);
  });

  it('INR E increments; DAD D adds DE to HL', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    // First INR E
    cpu.programCounter = 0x27;
    cpu.memory[0x27] = 0x1c; // INR E
    cpu.registers.e = 0xFF;
    cpu.step();
    expect(cpu.registers.e).toBe(0x00);
    expect(cpu.flags.zero).toBe(1);
    // Now DAD D
    cpu.memory[0x28] = 0x19; // DAD D
    cpu.programCounter = 0x28;
    cpu.registers.h = 0x00;
    cpu.registers.l = 0x01;
    cpu.registers.d = 0x00;
    cpu.registers.e = 0x01;
    cpu.cpuCycle = 0;
    cpu.step();
    expect(cpu.registers.h).toBe(0x00);
    expect(cpu.registers.l).toBe(0x02);
    expect(cpu.flags.carry).toBe(0);
    expect(cpu.programCounter).toBe(0x28 + 1);
    expect(cpu.cpuCycle).toBe(10);
  });

  it('DCR E and MVI E', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x29;
    cpu.memory[0x29] = 0x1d; // DCR E
    cpu.registers.e = 0x10;
    cpu.step();
    expect(cpu.registers.e).toBe(0x0F);
    expect(cpu.flags.auxiliaryCarry).toBe(1);
    cpu.programCounter = 0x2A;
    cpu.cpuCycle = 0;
    cpu.memory[0x2A] = 0x1e; // MVI E
    cpu.memory[0x2B] = 0x5A;
    cpu.step();
    expect(cpu.registers.e).toBe(0x5A);
    expect(cpu.programCounter).toBe(0x2A + 2);
    expect(cpu.cpuCycle).toBe(7);
  });
  // Extra group for more opcodes
  it('RLC rotates A left and sets CY=old bit7; PC/cycles updated', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x40;
    cpu.cpuCycle = 0;
    cpu.registers.accumulator = 0b1000_0001; // 0x81
    cpu.memory[0x40] = 0x07; // RLC
    cpu.step();
    // 0x81 -> shift left => 0x02, bit0 becomes old msb=1 => 0x03
    expect(cpu.registers.accumulator).toBe(0x03);
    expect(cpu.flags.carry).toBe(1);
    expect(cpu.programCounter).toBe(0x40 + 1);
    expect(cpu.cpuCycle).toBe(4);
  });

  it('RAL rotates A left through carry; PC/cycles updated', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x51;
    cpu.cpuCycle = 0;
    cpu.registers.accumulator = 0b0100_0000; // 0x40
    cpu.flags.carry = 1;
    cpu.memory[0x51] = 0x17; // RAL
    cpu.step();
    // 0x40 << 1 = 0x80, bit0 becomes old CY=1 => 0x81; CY=old bit7=0
    expect(cpu.registers.accumulator).toBe(0x81);
    expect(cpu.flags.carry).toBe(0);
    expect(cpu.programCounter).toBe(0x51 + 1);
    expect(cpu.cpuCycle).toBe(4);
  });

  it('RAR rotates A right through carry; PC/cycles updated', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x52;
    cpu.cpuCycle = 0;
    cpu.registers.accumulator = 0b0000_0001; // 0x01
    cpu.flags.carry = 1;
    cpu.memory[0x52] = 0x1f; // RAR
    cpu.step();
    // 0x01 >> 1 = 0x00, bit7 becomes old CY=1 => 0x80; CY=old bit0=1
    expect(cpu.registers.accumulator).toBe(0x80);
    expect(cpu.flags.carry).toBe(1);
    expect(cpu.programCounter).toBe(0x52 + 1);
    expect(cpu.cpuCycle).toBe(4);
  });
});


describe('CPU8080 MOV instructions (subset)', () => {
  it('MOV B,B leaves B unchanged; MOV B,C copies C to B', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    // MOV B,B
    cpu.programCounter = 0x00;
    cpu.registers.b = 0x5A;
    cpu.memory[0x00] = 0x40; // MOV B,B
    cpu.step();
    expect(cpu.registers.b).toBe(0x5A);
    expect(cpu.programCounter).toBe(0x00 + 1);
    expect(cpu.cpuCycle).toBe(5);
    // MOV B,C
    cpu.programCounter = 0x01;
    cpu.cpuCycle = 0;
    cpu.registers.c = 0xA5;
    cpu.memory[0x01] = 0x41; // MOV B,C
    cpu.step();
    expect(cpu.registers.b).toBe(0xA5);
    expect(cpu.programCounter).toBe(0x01 + 1);
    expect(cpu.cpuCycle).toBe(5);
  });

  it('MOV C,B copies B to C', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x100).fill(0);
    cpu.programCounter = 0x10;
    cpu.registers.b = 0x33;
    cpu.memory[0x10] = 0x48; // MOV C,B
    cpu.step();
    expect(cpu.registers.c).toBe(0x33);
    expect(cpu.programCounter).toBe(0x10 + 1);
    expect(cpu.cpuCycle).toBe(5);
  });

  it('MOV M,A writes A to (HL); MOV A,M reads (HL) to A', () => {
    const cpu = new CPU8080();
    cpu.memory = new Array(0x10000).fill(0);
    // Set HL
    cpu.registers.h = 0x20;
    cpu.registers.l = 0x30;
    const addr = 0x2030;
    // MOV M,A
    cpu.programCounter = 0x20;
    cpu.registers.accumulator = 0x7B;
    cpu.memory[0x20] = 0x77; // MOV M,A
    cpu.step();
    expect(cpu.memory[addr]).toBe(0x7B);
    expect(cpu.programCounter).toBe(0x20 + 1);
    expect(cpu.cpuCycle).toBe(7);
    // MOV A,M
    cpu.programCounter = 0x21;
    cpu.cpuCycle = 0;
    cpu.memory[addr] = 0x6C;
    cpu.memory[0x21] = 0x7e; // MOV A,M
    cpu.step();
    expect(cpu.registers.accumulator).toBe(0x6C);
    expect(cpu.programCounter).toBe(0x21 + 1);
    expect(cpu.cpuCycle).toBe(7);
  });
});
