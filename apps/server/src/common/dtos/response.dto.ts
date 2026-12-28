export class MetaResponseDto {
  constructor(
    readonly statusCode: number,
    readonly message = '',
    readonly error = '',
  ) {}
}

export class ResponseDto<T> {
  readonly result: { data: T | null };

  constructor(
    data: T | null | undefined,
    readonly meta: MetaResponseDto,
  ) {
    this.result = { data: data ?? null };
  }
}
