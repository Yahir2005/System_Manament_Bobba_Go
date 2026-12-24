import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { UsersService } from '../../service/users-service';
import { UserItem } from '../../models/user.model';
import { AuthService } from '../../../auth/service/service-auth';

@Component({
  selector: 'app-user-form',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './user-form.html',
  styleUrl: './user-form.scss'
})
export class UserForm implements OnInit {
  private fb = inject(FormBuilder);
  private usersService = inject(UsersService);
  authService = inject(AuthService);

  employeeForm!: FormGroup;

  // Signals para compatibilidad con Angular 22 zoneless
  users = signal<UserItem[]>([]);
  isLoading = signal(true);
  isSubmitting = signal(false);
  actionLoadingId = signal<number | null>(null);
  errorMessage = signal('');
  successMessage = signal('');
  mostrarPassword = signal(false);
  filterStatus = signal<'all' | 'active' | 'inactive'>('all');

  // Computed: lista filtrada de usuarios
  filteredUsers = computed(() => {
    const list = this.users();
    const filter = this.filterStatus();
    if (filter === 'active') {
      return list.filter((u) => this.isUserActive(u));
    }
    if (filter === 'inactive') {
      return list.filter((u) => !this.isUserActive(u));
    }
    return list;
  });

  // Computed: contadores de personal
  activeCount = computed(() => this.users().filter((u) => this.isUserActive(u)).length);
  inactiveCount = computed(() => this.users().filter((u) => !this.isUserActive(u)).length);

  ngOnInit(): void {
    this.initForm();
    this.loadUsers();
  }

  private initForm(): void {
    this.employeeForm = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]]
    });
  }

  loadUsers(): void {
    this.isLoading.set(true);
    this.usersService.getUsers().subscribe({
      next: (data) => {
        this.users.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Error al cargar usuarios:', err);
        this.isLoading.set(false);
        this.errorMessage.set('No se pudo cargar la lista de empleados.');
      }
    });
  }

  onSubmit(): void {
    if (this.employeeForm.invalid) {
      this.employeeForm.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');

    const payload = {
      name: this.employeeForm.get('name')?.value.trim(),
      email: this.employeeForm.get('email')?.value.trim().toLowerCase(),
      password: this.employeeForm.get('password')?.value,
      id_role: 2 // 2: Empleado de mostrador
    };

    this.usersService.createEmployee(payload).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        this.successMessage.set(`Empleado "${res.user.name}" registrado exitosamente.`);
        this.employeeForm.reset();
        // Agregar reactivamente a la lista de usuarios
        this.users.update((list) => [...list, res.user]);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(err.error?.message || err.error?.error || 'Error al registrar la cuenta de empleado.');
      }
    });
  }

  // Dar de baja o reactivar empleado
  toggleUserStatus(user: UserItem): void {
    const isCurrentlyActive = this.isUserActive(user);
    const newStatus = !isCurrentlyActive;
    const actionText = newStatus ? 'reactivar' : 'dar de baja';

    const confirmMsg = `¿Estás seguro de que deseas ${actionText} a ${user.name}?${!newStatus ? ' No podrá iniciar sesión hasta que sea reactivado.' : ''}`;
    if (!confirm(confirmMsg)) {
      return;
    }

    this.actionLoadingId.set(user.id_user);
    this.errorMessage.set('');
    this.successMessage.set('');

    this.usersService.updateUserStatus(user.id_user, newStatus).subscribe({
      next: (res) => {
        this.actionLoadingId.set(null);
        this.successMessage.set(
          `Empleado "${user.name}" ha sido ${newStatus ? 'reactivado' : 'dado de baja'} exitosamente.`
        );
        // Actualizar el estado en el signal
        this.users.update((list) =>
          list.map((u) => (u.id_user === user.id_user ? { ...u, is_active: newStatus ? 1 : 0 } : u))
        );
      },
      error: (err) => {
        this.actionLoadingId.set(null);
        this.errorMessage.set(err.error?.message || err.error?.error || 'Error al cambiar estatus del empleado.');
      }
    });
  }

  // Comprueba si un usuario está activo
  isUserActive(user: UserItem): boolean {
    return user.is_active === 1 || user.is_active === true;
  }

  // Verifica si el usuario listado es el que tiene la sesión activa actualmente
  isCurrentUser(user: UserItem): boolean {
    const active = this.authService.getCurrentUser();
    return active ? active.id_user === user.id_user : false;
  }

  // Obtiene etiqueta amigable de rol
  getRoleName(user: UserItem): string {
    const role = typeof user.role === 'string' ? user.role : user.role?.name;
    if (role === 'administrator' || user.id_role === 1) return 'Administrador';
    if (role === 'employee' || user.id_role === 2) return 'Empleado de Mostrador';
    return 'Cliente';
  }

  toggleMostrarPassword(): void {
    this.mostrarPassword.update((v) => !v);
  }
}

export { UserForm as UserFormComponent };
