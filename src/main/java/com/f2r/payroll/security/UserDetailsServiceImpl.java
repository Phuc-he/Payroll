package com.f2r.payroll.security;

import com.f2r.payroll.entity.Employee;
import com.f2r.payroll.repository.EmployeeRepository;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.Collections;

@Service
@RequiredArgsConstructor
public class UserDetailsServiceImpl implements UserDetailsService {

    private final EmployeeRepository employeeRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.admin.password:Anhday99}")
    private String adminRawPassword;

    private String encodedAdminPassword;

    @PostConstruct
    public void init() {
        this.encodedAdminPassword = passwordEncoder.encode(adminRawPassword);
    }

    @Override
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
        if ("admin".equals(username)) {
            return new User("admin", encodedAdminPassword, Collections.singletonList(new SimpleGrantedAuthority("ROLE_ADMIN")));
        }

        Employee employee = employeeRepository.findById(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found: " + username));

        if (Boolean.TRUE.equals(employee.getIsDeleted())) {
            throw new UsernameNotFoundException("User has been deleted or deactivated: " + username);
        }

        String role = employee.getRole() != null ? employee.getRole() : "ROLE_USER";

        if (employee.getPassword() == null) {
            employee.setPassword(passwordEncoder.encode("123456"));
            employee.setIsFirstLogin(true);
            employeeRepository.save(employee);
        }

        return new User(employee.getId(), employee.getPassword(), Collections.singletonList(new SimpleGrantedAuthority(role)));
    }
}
