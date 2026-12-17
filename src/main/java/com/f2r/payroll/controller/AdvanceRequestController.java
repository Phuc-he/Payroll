package com.f2r.payroll.controller;

import com.f2r.payroll.dto.EmployeeOverviewItem;
import com.f2r.payroll.dto.MonthlyPayrollResponse;
import com.f2r.payroll.entity.AdvanceRequest;
import com.f2r.payroll.entity.Employee;
import com.f2r.payroll.repository.AdvanceRequestRepository;
import com.f2r.payroll.repository.EmployeeRepository;
import com.f2r.payroll.service.AdvancePaymentService;
import com.f2r.payroll.service.ReportService;
import com.f2r.payroll.service.TelegramService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/payroll/advance-requests")
@RequiredArgsConstructor
public class AdvanceRequestController {

    private final AdvanceRequestRepository advanceRequestRepository;
    private final EmployeeRepository employeeRepository;
    private final TelegramService telegramService;
    private final AdvancePaymentService advancePaymentService;
    private final ReportService reportService;

    // 1. Employee creates a request
    @PostMapping
    public ResponseEntity<?> createRequest(Authentication auth, @RequestBody Map<String, Object> payload) {
        String empId = auth.getName();
        if ("admin".equals(empId)) {
            return ResponseEntity.badRequest().body("Admin cannot request advance salary.");
        }

        Employee emp = employeeRepository.findById(empId)
                .orElseThrow(() -> new RuntimeException("Employee not found"));

        Double amount = Double.valueOf(payload.get("amount").toString());
        String reason = (String) payload.get("reason");

        AdvanceRequest req = AdvanceRequest.builder()
                .employee(emp)
                .amount(amount)
                .reason(reason)
                .requestDate(LocalDateTime.now())
                .status("PENDING")
                .build();

        advanceRequestRepository.save(req);

        // Lấy nhanh số dư tháng hiện tại để gửi kèm thông báo Telegram cho Admin
        LocalDate today = LocalDate.now();
        BigDecimal totalWage = null;
        BigDecimal totalAdvance = null;
        BigDecimal actualReceived = null;
        try {
            MonthlyPayrollResponse stats = reportService.calculateMonthlyPayroll(empId, today.getMonthValue(), today.getYear());
            if (stats != null) {
                totalWage = stats.getTotalWage();
                totalAdvance = stats.getTotalAdvance();
                actualReceived = stats.getActualReceived();
            }
        } catch (Exception ignored) {
            // Vẫn gửi thông báo Telegram kể cả khi không tính được số dư
        }

        // Send Telegram Notification with interactive action buttons + current balance
        telegramService.sendAdvanceRequestNotification(
                req.getId(), emp.getFullName(), emp.getId(), amount, reason,
                totalWage, totalAdvance, actualReceived, today.getMonthValue(), today.getYear()
        );

        return ResponseEntity.ok(toDto(req, actualReceived));
    }

    // 2. Employee gets their own requests
    @GetMapping("/me")
    public ResponseEntity<List<AdvanceRequestDTO>> getMyRequests(Authentication auth) {
        String empId = auth.getName();
        List<AdvanceRequest> requests = advanceRequestRepository.findByEmployeeIdWithEmployeeOrderByRequestDateDesc(empId);
        BigDecimal myBalance = null;
        if (!requests.isEmpty() && !"admin".equals(empId)) {
            try {
                LocalDate today = LocalDate.now();
                MonthlyPayrollResponse stats = reportService.calculateMonthlyPayroll(empId, today.getMonthValue(), today.getYear());
                if (stats != null) myBalance = stats.getActualReceived();
            } catch (Exception ignored) {}
        }
        final BigDecimal currentBalance = myBalance;
        return ResponseEntity.ok(requests.stream().map(r -> toDto(r, currentBalance)).toList());
    }

    // 3. Admin gets all requests
    @GetMapping
    public ResponseEntity<List<AdvanceRequestDTO>> getAllRequests(Authentication auth) {
        if (!"admin".equals(auth.getName())) {
            return ResponseEntity.status(403).build();
        }
        List<AdvanceRequest> requests = advanceRequestRepository.findAllWithEmployeeOrderByRequestDateDesc();

        // Tính số dư hiện tại của tất cả NV bằng 1 lần gọi (4 query gộp, KHÔNG N+1)
        Map<String, BigDecimal> balanceByEmp = new HashMap<>();
        boolean hasPending = requests.stream().anyMatch(r -> "PENDING".equals(r.getStatus()));
        if (hasPending) {
            LocalDate today = LocalDate.now();
            List<EmployeeOverviewItem> overviews = reportService.getAllEmployeeOverviews(today.getMonthValue(), today.getYear());
            for (EmployeeOverviewItem item : overviews) {
                balanceByEmp.put(item.getId(), item.getActualReceived());
            }
        }

        return ResponseEntity.ok(requests.stream().map(r -> {
            BigDecimal bal = (r.getEmployee() != null && "PENDING".equals(r.getStatus()))
                    ? balanceByEmp.get(r.getEmployee().getId())
                    : null;
            return toDto(r, bal);
        }).toList());
    }

    // 4. Admin pays the request
    @PutMapping("/{id}/pay")
    public ResponseEntity<?> payRequest(Authentication auth, @PathVariable Long id) {
        if (!"admin".equals(auth.getName())) {
            return ResponseEntity.status(403).build();
        }

        Optional<AdvanceRequest> optReq = advanceRequestRepository.findByIdWithEmployee(id);
        if (optReq.isEmpty()) return ResponseEntity.notFound().build();

        AdvanceRequest req = optReq.get();
        if ("PAID".equals(req.getStatus())) {
            return ResponseEntity.badRequest().body("Yêu cầu này đã được thanh toán rồi.");
        }

        // Create Advance Payment to deduct from salary
        com.f2r.payroll.dto.AdvancePaymentRequest paymentReq = new com.f2r.payroll.dto.AdvancePaymentRequest();
        paymentReq.setEmployeeId(req.getEmployee().getId());
        paymentReq.setAmount(java.math.BigDecimal.valueOf(req.getAmount()));
        paymentReq.setAdvanceDate(LocalDate.now());
        paymentReq.setNotes("Giải ngân ứng lương: " + req.getReason());
        
        advancePaymentService.createAdvancePayment(paymentReq);

        // Update Request Status
        req.setStatus("PAID");
        req.setProcessDate(LocalDateTime.now());
        advanceRequestRepository.save(req);

        return ResponseEntity.ok(toDto(req));
    }

    // 5. Admin rejects the request
    @PutMapping("/{id}/reject")
    public ResponseEntity<?> rejectRequest(Authentication auth, @PathVariable Long id) {
        if (!"admin".equals(auth.getName())) {
            return ResponseEntity.status(403).build();
        }

        Optional<AdvanceRequest> optReq = advanceRequestRepository.findByIdWithEmployee(id);
        if (optReq.isEmpty()) return ResponseEntity.notFound().build();

        AdvanceRequest req = optReq.get();
        if (!"PENDING".equals(req.getStatus())) {
            return ResponseEntity.badRequest().body("Chỉ có thể từ chối yêu cầu ĐANG XỬ LÝ.");
        }

        req.setStatus("REJECTED");
        req.setProcessDate(LocalDateTime.now());
        advanceRequestRepository.save(req);

        return ResponseEntity.ok(toDto(req));
    }

    // 6. Employee (owner) or Admin updates a PENDING request
    @PutMapping("/{id}")
    public ResponseEntity<?> updateRequest(
            Authentication auth,
            @PathVariable Long id,
            @RequestBody Map<String, Object> payload) {
        Optional<AdvanceRequest> optReq = advanceRequestRepository.findByIdWithEmployee(id);
        if (optReq.isEmpty()) return ResponseEntity.notFound().build();

        AdvanceRequest req = optReq.get();
        String currentUser = auth.getName();
        boolean isAdmin = "admin".equals(currentUser)
                || auth.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
        boolean isOwner = req.getEmployee() != null && currentUser.equals(req.getEmployee().getId());

        if (!isAdmin && !isOwner) {
            return ResponseEntity.status(403).body("Bạn không có quyền sửa yêu cầu này.");
        }
        if (!"PENDING".equals(req.getStatus())) {
            return ResponseEntity.badRequest().body("Chỉ có thể sửa yêu cầu đang chờ xử lý.");
        }

        if (payload.get("amount") == null) {
            return ResponseEntity.badRequest().body("Số tiền ứng không được để trống.");
        }
        double newAmount;
        try {
            newAmount = Double.parseDouble(payload.get("amount").toString());
        } catch (NumberFormatException e) {
            return ResponseEntity.badRequest().body("Số tiền không hợp lệ.");
        }
        if (newAmount <= 0) {
            return ResponseEntity.badRequest().body("Số tiền ứng phải lớn hơn 0.");
        }

        String newReason = payload.get("reason") != null ? payload.get("reason").toString().trim() : "";
        if (newReason.isEmpty()) {
            return ResponseEntity.badRequest().body("Lý do ứng lương không được để trống.");
        }

        Double oldAmount = req.getAmount();
        req.setAmount(newAmount);
        req.setReason(newReason);
        advanceRequestRepository.save(req);

        // Báo Telegram cho Admin biết yêu cầu vừa được chỉnh sửa
        if (req.getEmployee() != null) {
            String msg = String.format(
                    "✏️ <b>YÊU CẦU ỨNG LƯƠNG #%d ĐÃ ĐƯỢC CHỈNH SỬA</b>\n\n" +
                    "👤 <b>Nhân viên:</b> %s (<code>%s</code>)\n" +
                    "💰 <b>Số tiền:</b> <s>%,.0f VNĐ</s> → <b>%,.0f VNĐ</b>\n" +
                    "📝 <b>Lý do mới:</b> %s",
                    req.getId(),
                    req.getEmployee().getFullName(), req.getEmployee().getId(),
                    oldAmount != null ? oldAmount : 0.0, newAmount,
                    newReason
            );
            telegramService.sendMessage(msg);
        }

        return ResponseEntity.ok(toDto(req));
    }

    // 7. Employee (owner) or Admin deletes/cancels a PENDING request
    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteRequest(Authentication auth, @PathVariable Long id) {
        Optional<AdvanceRequest> optReq = advanceRequestRepository.findByIdWithEmployee(id);
        if (optReq.isEmpty()) return ResponseEntity.notFound().build();

        AdvanceRequest req = optReq.get();
        String currentUser = auth.getName();
        boolean isAdmin = "admin".equals(currentUser)
                || auth.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
        boolean isOwner = req.getEmployee() != null && currentUser.equals(req.getEmployee().getId());

        if (!isAdmin && !isOwner) {
            return ResponseEntity.status(403).body("Bạn không có quyền xóa yêu cầu này.");
        }
        if (!"PENDING".equals(req.getStatus())) {
            return ResponseEntity.badRequest().body("Chỉ có thể xóa yêu cầu đang chờ xử lý.");
        }

        advanceRequestRepository.delete(req);

        // Báo Telegram cho Admin biết nhân viên đã hủy yêu cầu để tránh chuyển khoản nhầm
        if (req.getEmployee() != null) {
            String msg = String.format(
                    "🗑️ <b>YÊU CẦU ỨNG LƯƠNG #%d ĐÃ BỊ HỦY</b>\n\n" +
                    "👤 <b>Nhân viên:</b> %s (<code>%s</code>)\n" +
                    "💰 <b>Số tiền cũ:</b> %,.0f VNĐ\n" +
                    "📝 <b>Lý do cũ:</b> %s",
                    req.getId(),
                    req.getEmployee().getFullName(), req.getEmployee().getId(),
                    req.getAmount() != null ? req.getAmount() : 0.0,
                    req.getReason() != null ? req.getReason() : "Không có"
            );
            telegramService.sendMessage(msg);
        }

        return ResponseEntity.noContent().build();
    }

    private AdvanceRequestDTO toDto(AdvanceRequest req) {
        return toDto(req, null);
    }

    private AdvanceRequestDTO toDto(AdvanceRequest req, BigDecimal currentActualReceived) {
        AdvanceRequestDTO dto = new AdvanceRequestDTO();
        dto.setId(req.getId());
        dto.setAmount(req.getAmount());
        dto.setReason(req.getReason());
        dto.setRequestDate(req.getRequestDate());
        dto.setStatus(req.getStatus());
        dto.setProcessDate(req.getProcessDate());
        dto.setCurrentActualReceived(currentActualReceived);
        if (req.getEmployee() != null) {
            EmployeeDTO empDto = new EmployeeDTO();
            empDto.setId(req.getEmployee().getId());
            empDto.setFullName(req.getEmployee().getFullName());
            empDto.setBankName(req.getEmployee().getBankName());
            empDto.setBankAccountNumber(req.getEmployee().getBankAccountNumber());
            dto.setEmployee(empDto);
        }
        return dto;
    }

    @lombok.Data
    public static class AdvanceRequestDTO {
        private Long id;
        private Double amount;
        private String reason;
        @com.fasterxml.jackson.annotation.JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss")
        private LocalDateTime requestDate;
        private String status;
        @com.fasterxml.jackson.annotation.JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss")
        private LocalDateTime processDate;
        private BigDecimal currentActualReceived;
        private EmployeeDTO employee;
    }

    @lombok.Data
    public static class EmployeeDTO {
        private String id;
        private String fullName;
        private String bankName;
        private String bankAccountNumber;
    }
}
