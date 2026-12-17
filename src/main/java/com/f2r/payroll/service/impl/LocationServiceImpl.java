package com.f2r.payroll.service.impl;

import com.f2r.payroll.entity.Location;
import com.f2r.payroll.repository.LocationRepository;
import com.f2r.payroll.repository.WorkScheduleRepository;
import com.f2r.payroll.service.LocationService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class LocationServiceImpl implements LocationService {

    private final LocationRepository locationRepository;
    private final WorkScheduleRepository workScheduleRepository;

    @Override
    @Transactional(readOnly = true)
    public List<Location> getAllLocations() {
        return locationRepository.findAllByOrderByNameAsc();
    }

    @Override
    @Transactional
    public Location createLocation(String name) {
        String trimmed = name != null ? name.trim() : "";
        if (trimmed.isEmpty()) {
            throw new IllegalArgumentException("Tên địa điểm không được để trống!");
        }
        if (locationRepository.existsByNameIgnoreCase(trimmed)) {
            throw new IllegalArgumentException("Địa điểm \"" + trimmed + "\" đã tồn tại!");
        }
        return locationRepository.save(Location.builder().name(trimmed).build());
    }

    @Override
    @Transactional
    public Location updateLocation(Long id, String name) {
        Location location = locationRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy địa điểm #" + id));

        String trimmed = name != null ? name.trim() : "";
        if (trimmed.isEmpty()) {
            throw new IllegalArgumentException("Tên địa điểm không được để trống!");
        }
        if (locationRepository.existsByNameIgnoreCaseAndIdNot(trimmed, id)) {
            throw new IllegalArgumentException("Địa điểm \"" + trimmed + "\" đã tồn tại!");
        }
        location.setName(trimmed);
        return locationRepository.save(location);
    }

    @Override
    @Transactional
    public void deleteLocation(Long id) {
        if (!locationRepository.existsById(id)) {
            throw new IllegalArgumentException("Không tìm thấy địa điểm #" + id);
        }
        if (workScheduleRepository.existsByLocationId(id)) {
            throw new IllegalArgumentException("Không thể xóa địa điểm này vì đã có ca làm việc sử dụng!");
        }
        locationRepository.deleteById(id);
    }
}
