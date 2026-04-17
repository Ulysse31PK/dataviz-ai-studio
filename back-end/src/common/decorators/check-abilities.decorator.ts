import { SetMetadata } from '@nestjs/common';

export interface AbilityRequirement {
  action: string;
  subject: string;
}

export const CHECK_ABILITIES_KEY = 'check_abilities';

export const CheckAbilities = (...requirements: AbilityRequirement[]) =>
  SetMetadata(CHECK_ABILITIES_KEY, requirements);
