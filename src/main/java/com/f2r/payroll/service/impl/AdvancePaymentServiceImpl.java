package com.f2r.payroll.service.impl;

import com.f2r.payroll.dto.AdvancePaymentRequest;
import com.f2r.payroll.entity.AdvancePayment;
import com.f2r.payroll.entity.Employee;
import com.f2r.payroll.repository.AdvancePaymentRepository;
import com.f2r.payroll.repository.EmployeeRepository;
import com.f2r.payroll.service.AdvancePaymentService;
import com.f2r.payroll.service.ZaloNotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
@RequiredArgsConstructor
public class AdvancePaymentServiceImpl implements AdvancePaymentService {

    private final AdvancePaymentRepository advancePaymentRepository;
    private final EmployeeRepository employeeRepository;
    private final ZaloNotificationService zaloNotificationService;
    private final TransactionTemplate transactionTemplate;

    @Override
    public AdvancePayment createAdvancePayment(AdvancePaymentRequest request) {
        // Chỉ mở transaction DB cho phần lưu dữ liệu, giải phóng connection trước khi gọi Zalo/Telegram HTTP
        AdvancePayment saved = transactionTemplate.execute(status -> {
            Employee employee = employeeRepository.findById(request.getEmployeeId())
                    .orElseThrow(() -> new IllegalArgumentException("Employee not found"));

            AdvancePayment payment = AdvancePayment.builder()
                    .employee(employee)
                    .amount(request.getAmount())
                    .advanceDate(request.getAdvanceDate())
                    .notes(request.getNotes())
                    .build();

            return advancePaymentRepository.save(payment);
        });

        if (saved != null) {
            // Tự động gửi thông báo qua Zalo cho nhân viên sau khi đã commit DB (tránh giữ connection idle in transaction)
            zaloNotificationService.sendPaymentNotification(saved.getEmployee(), saved.getAmount(), saved.getNotes(), saved.getAdvanceDate());
        }

        return saved;
    }

    @Override
    @Transactional
    public AdvancePayment updateAdvancePayment(Long id, AdvancePaymentRequest request) {
        AdvancePayment payment = advancePaymentRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phiếu ứng lương #" + id));

        if (request.getAmount() != null) {
            payment.setAmount(request.getAmount());
        }
        if (request.getAdvanceDate() != null) {
            payment.setAdvanceDate(request.getAdvanceDate());
        }
        payment.setNotes(request.getNotes());

        if (request.getEmployeeId() != null && !request.getEmployeeId().isEmpty()) {
            Employee employee = employeeRepository.findById(request.getEmployeeId())
                    .orElseThrow(() -> new IllegalArgumentException("Employee not found: " + request.getEmployeeId()));
            payment.setEmployee(employee);
        }

        return advancePaymentRepository.save(payment);
    }

    @Override
    @Transactional
    public void deleteAdvancePayment(Long id) {
        if (!advancePaymentRepository.existsById(id)) {
            throw new IllegalArgumentException("Không tìm thấy phiếu ứng lương #" + id);
        }
        advancePaymentRepository.deleteById(id);
    }
}
