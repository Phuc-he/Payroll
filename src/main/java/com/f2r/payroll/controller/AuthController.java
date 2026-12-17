package com.f2r.payroll.controller;

import com.f2r.payroll.entity.Employee;
import com.f2r.payroll.repository.EmployeeRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/payroll/auth")
@RequiredArgsConstructor
public class AuthController {

    private final EmployeeRepository employeeRepository;
    private final PasswordEncoder passwordEncoder;

    @GetMapping("/me")
    public Map<String, Object> getCurrentUser(Authentication authentication) {
        Map<String, Object> userDetails = new HashMap<>();
        if (authentication != null && authentication.isAuthenticated()) {
            String username = authentication.getName();
            userDetails.put("username", username);
            userDetails.put("roles", authentication.getAuthorities().stream()
                    .map(GrantedAuthority::getAuthority)
                    .collect(Collectors.toList()));

            if ("admin".equals(username)) {
                userDetails.put("fullName", "Quản trị viên");
            } else {
                Employee emp = employeeRepository.findById(username).orElse(null);
                if (emp != null) {
                    userDetails.put("fullName", emp.getFullName());
                    userDetails.put("phoneNumber", emp.getPhoneNumber());
                    userDetails.put("isFirstLogin", emp.getIsFirstLogin());
                    userDetails.put("bankName", emp.getBankName());
                    userDetails.put("bankAccountNumber", emp.getBankAccountNumber());
                }
            }
        } else {
            userDetails.put("error", "Not authenticated");
        }
        return userDetails;
    }

    @PostMapping("/change-password")
    public ResponseEntity<Map<String, String>> changePassword(
            Authentication authentication,
            @RequestBody Map<String, String> payload) {
        if (authentication == null || !authentication.isAuthenticated() || "admin".equals(authentication.getName())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Tài khoản này không hỗ trợ đổi mật khẩu tại đây."));
        }

        String newPassword = payload.get("newPassword");
        if (newPassword == null || newPassword.trim().length() < 4) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Mật khẩu mới phải có ít nhất 4 ký tự."));
        }

        Employee emp = employeeRepository.findById(authentication.getName()).orElse(null);
        if (emp == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message", "Không tìm thấy tài khoản nhân viên."));
        }

        // Nếu không phải lần đăng nhập đầu tiên, bắt buộc xác thực mật khẩu hiện tại
        boolean isFirstLogin = Boolean.TRUE.equals(emp.getIsFirstLogin());
        if (!isFirstLogin) {
            String currentPassword = payload.get("currentPassword");
            if (currentPassword == null || currentPassword.isEmpty()) {
                return ResponseEntity.badRequest()
                        .body(Map.of("message", "Vui lòng nhập mật khẩu hiện tại."));
            }
            if (emp.getPassword() == null || !passwordEncoder.matches(currentPassword, emp.getPassword())) {
                return ResponseEntity.badRequest()
                        .body(Map.of("message", "Mật khẩu hiện tại không chính xác!"));
            }
        }

        emp.setPassword(passwordEncoder.encode(newPassword.trim()));
        emp.setIsFirstLogin(false);
        employeeRepository.save(emp);

        return ResponseEntity.ok(Map.of("message", "Đổi mật khẩu thành công!"));
    }
}
