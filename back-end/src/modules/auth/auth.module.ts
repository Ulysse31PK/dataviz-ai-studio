import { RolesModule } from '@modules/roles/roles.module';
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CaslAbilityFactory } from './casl/casl-ability.factory';
import { PoliciesGuard } from './guards/policies.guard';
import { JwtStrategy } from './strategies/jwt.strategy';
import { TwoFactorService } from './two-factor.service';

@Module({
  imports: [PassportModule, JwtModule.register({}), RolesModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    TwoFactorService,
    JwtStrategy,
    CaslAbilityFactory,
    PoliciesGuard,
  ],
  exports: [AuthService, TwoFactorService, CaslAbilityFactory, PoliciesGuard],
})
export class AuthModule {}
