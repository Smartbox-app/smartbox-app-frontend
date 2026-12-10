import {
  IsEmpty,
  IsNotEmpty,
  Matches,
  MinLength,
  ValidateIf,
} from 'class-validator';

import { errors } from 'src/validation/errors';
import { ValidCharacters } from 'src/validators/areValidCharacters';

export class AddInvitedTenantDto {
  @ValidCharacters({
    message: errors.incorrect_characters,
  })
  @IsNotEmpty({
    message: errors.field_required,
  })
  name: string;

  @IsNotEmpty({
    message: errors.field_required,
  })
  @Matches(/^[a-z0-9-]*$/, {
    message: errors.incorrect_identifier,
  })
  identifier: string;

  @IsNotEmpty({
    message: errors.field_required,
  })
  @MinLength(8, {
    message: errors.min_chars(8),
  })
  pwd: string;

  @ValidateIf((o) => o.pwd !== o.pwd2)
  @IsNotEmpty({
    message: errors.field_required,
  })
  @IsEmpty({ message: errors.passwords_must_match })
  pwd2: string;
}
