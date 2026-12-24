import { Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AuthService } from '../../../features/auth/service/service-auth';

@Component({
  selector: 'app-navbar',
  imports: [CommonModule, RouterModule],
  templateUrl: './navbar.html',
  styleUrl: './navbar.scss'
})
export class Navbar {
  public authService = inject(AuthService);

  readonly currentUser = this.authService.currentUser;
  readonly isLoggedIn = computed(() => this.currentUser() !== null);
  readonly isClient = this.authService.isClientSignal;
  readonly isStaff = this.authService.isStaffSignal;
  readonly isAdmin = this.authService.isAdminSignal;

  readonly clientPoints = computed(() => this.currentUser()?.profile?.available_points ?? null);
  readonly clientTierName = computed(() => this.currentUser()?.profile?.tier_name ?? null);

  logout(): void {
    this.authService.logout();
  }
}

export { Navbar as NavbarComponent };
