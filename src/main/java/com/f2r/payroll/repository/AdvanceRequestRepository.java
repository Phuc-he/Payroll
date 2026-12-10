package com.f2r.payroll.repository;

import com.f2r.payroll.entity.AdvanceRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface AdvanceRequestRepository extends JpaRepository<AdvanceRequest, Long> {

    @Query("SELECT a FROM AdvanceRequest a JOIN FETCH a.employee WHERE a.employee.id = :employeeId ORDER BY a.requestDate DESC")
    List<AdvanceRequest> findByEmployeeIdWithEmployeeOrderByRequestDateDesc(@Param("employeeId") String employeeId);

    @Query("SELECT a FROM AdvanceRequest a JOIN FETCH a.employee ORDER BY a.requestDate DESC")
    List<AdvanceRequest> findAllWithEmployeeOrderByRequestDateDesc();

    @Query("SELECT a FROM AdvanceRequest a JOIN FETCH a.employee WHERE a.id = :id")
    Optional<AdvanceRequest> findByIdWithEmployee(@Param("id") Long id);

    Optional<AdvanceRequest> findFirstByStatusOrderByRequestDateDesc(String status);

    List<AdvanceRequest> findByEmployeeIdAndStatus(String employeeId, String status);
}
