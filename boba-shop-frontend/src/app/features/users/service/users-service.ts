import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CreateEmployeeDto, UserItem } from '../models/user.model';

@Injectable({
  providedIn: 'root'
})
export class UsersService {
  private http = inject(HttpClient);
  private apiUrl = 'http://localhost:3000/api/auth/users';

  // Obtener lista completa de usuarios y empleados (requiere rol Admin)
  getUsers(): Observable<UserItem[]> {
    return this.http.get<UserItem[]>(this.apiUrl);
  }

  // Crear una nueva cuenta de empleado de mostrador
  createEmployee(employee: CreateEmployeeDto): Observable<{ message: string; user: UserItem }> {
    return this.http.post<{ message: string; user: UserItem }>(this.apiUrl, employee);
  }

  // Dar de baja o reactivar a un empleado (cambiar is_active)
  updateUserStatus(id_user: number, is_active: boolean): Observable<{ message: string; user: UserItem }> {
    return this.http.patch<{ message: string; user: UserItem }>(`${this.apiUrl}/${id_user}/status`, { is_active });
  }
}
