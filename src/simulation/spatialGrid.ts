const TABLE_SIZE = 2048;
const TABLE_MASK = TABLE_SIZE - 1;

function hashCell(cx: number, cz: number): number {
  return (Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663)) & TABLE_MASK;
}

export class SpatialGrid {
  private readonly cellSize: number;
  private readonly invCellSize: number;
  private readonly heads = new Int32Array(TABLE_SIZE);
  private readonly next: Int32Array;
  private readonly cellX: Int32Array;
  private readonly cellZ: Int32Array;
  public readonly queryResult: Int32Array;

  constructor(capacity: number, cellSize: number) {
    this.cellSize = cellSize;
    this.invCellSize = 1 / cellSize;
    this.next = new Int32Array(capacity);
    this.cellX = new Int32Array(capacity);
    this.cellZ = new Int32Array(capacity);
    this.queryResult = new Int32Array(capacity);
    this.heads.fill(-1);
  }

  public clear(): void {
    this.heads.fill(-1);
  }

  public insert(index: number, x: number, z: number): void {
    const cx = Math.floor(x * this.invCellSize);
    const cz = Math.floor(z * this.invCellSize);
    const bucket = hashCell(cx, cz);
    this.cellX[index] = cx;
    this.cellZ[index] = cz;
    this.next[index] = this.heads[bucket];
    this.heads[bucket] = index;
  }

  public query(x: number, z: number, radius: number): number {
    const minCx = Math.floor((x - radius) * this.invCellSize);
    const maxCx = Math.floor((x + radius) * this.invCellSize);
    const minCz = Math.floor((z - radius) * this.invCellSize);
    const maxCz = Math.floor((z + radius) * this.invCellSize);

    let count = 0;
    const heads = this.heads;
    const next = this.next;
    const cellX = this.cellX;
    const cellZ = this.cellZ;
    const out = this.queryResult;

    for (let cx = minCx; cx <= maxCx; cx += 1) {
      for (let cz = minCz; cz <= maxCz; cz += 1) {
        let idx = heads[hashCell(cx, cz)];
        while (idx !== -1) {
          if (cellX[idx] === cx && cellZ[idx] === cz) {
            out[count] = idx;
            count += 1;
          }
          idx = next[idx];
        }
      }
    }

    return count;
  }

  public getCellSize(): number {
    return this.cellSize;
  }
}
