import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Users,
  UserSquare2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { UserRole } from "@/features/auth/types";
import { ApiError } from "@/lib/apiClient";
import {
  createClass,
  createGuardian,
  createStudent,
  createTeacher,
  deleteClass,
  deleteGuardian,
  deleteStudent,
  deleteTeacher,
  listClasses,
  listGuardians,
  listStudents,
  listTeachers,
  updateClass,
  updateGuardian,
  updateStudent,
  updateTeacher,
  type ClassItem,
  type GuardianItem,
  type StudentItem,
  type TeacherItem,
} from "./api";

export default function MasterDataPage() {
  const [activeTab, setActiveTab] = useState<string>("students");

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [guardians, setGuardians] = useState<GuardianItem[]>([]);
  const [teachers, setTeachers] = useState<TeacherItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [studentQuery, setStudentQuery] = useState<string>("");

  // Dialog states: Class
  const [classDialogOpen, setClassDialogOpen] = useState<boolean>(false);
  const [editingClass, setEditingClass] = useState<ClassItem | null>(null);
  const [className, setClassName] = useState<string>("");
  const [classTingkat, setClassTingkat] = useState<string>("XII");
  const [classWaliId, setClassWaliId] = useState<string>("");

  // Dialog states: Student
  const [studentDialogOpen, setStudentDialogOpen] = useState<boolean>(false);
  const [editingStudent, setEditingStudent] = useState<StudentItem | null>(null);
  const [stuNisn, setStuNisn] = useState<string>("");
  const [stuNama, setStuNama] = useState<string>("");
  const [stuClassId, setStuClassId] = useState<string>("");
  const [stuGender, setStuGender] = useState<"L" | "P">("L");
  const [stuActive, setStuActive] = useState<boolean>(true);

  // Dialog states: Guardian
  const [guardianDialogOpen, setGuardianDialogOpen] = useState<boolean>(false);
  const [editingGuardian, setEditingGuardian] = useState<GuardianItem | null>(
    null
  );
  const [guaStudentId, setGuaStudentId] = useState<string>("");
  const [guaNama, setGuaNama] = useState<string>("");
  const [guaHubungan, setGuaHubungan] = useState<"ayah" | "ibu" | "wali">(
    "ayah"
  );
  const [guaWhatsapp, setGuaWhatsapp] = useState<string>("");
  const [guaPrimary, setGuaPrimary] = useState<boolean>(true);

  // Dialog states: Teacher
  const [teacherDialogOpen, setTeacherDialogOpen] = useState<boolean>(false);
  const [editingTeacher, setEditingTeacher] = useState<TeacherItem | null>(null);
  const [teaNama, setTeaNama] = useState<string>("");
  const [teaEmail, setTeaEmail] = useState<string>("");
  const [teaPassword, setTeaPassword] = useState<string>("");
  const [teaHp, setTeaHp] = useState<string>("");
  const [teaRole, setTeaRole] = useState<UserRole>("guru_piket");
  const [teaActive, setTeaActive] = useState<boolean>(true);

  const [saving, setSaving] = useState<boolean>(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [clsRes, stuRes, guaRes, teaRes] = await Promise.all([
        listClasses(),
        listStudents({ q: studentQuery }),
        listGuardians(),
        listTeachers(),
      ]);
      setClasses(clsRes);
      setStudents(stuRes);
      setGuardians(guaRes);
      setTeachers(teaRes);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Gagal memuat Master Data sekolah."
      );
    } finally {
      setLoading(false);
    }
  }, [studentQuery]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // --- Class handlers ---
  const openClassDialog = (cls?: ClassItem) => {
    setEditingClass(cls ?? null);
    setClassName(cls?.nama_kelas ?? "");
    setClassTingkat(cls?.tingkat ?? "XII");
    setClassWaliId(cls?.wali_kelas_id ?? "");
    setClassDialogOpen(true);
  };

  const handleSaveClass = async () => {
    setSaving(true);
    setErrorMessage(null);
    try {
      const payload = {
        nama_kelas: className.trim(),
        tingkat: classTingkat,
        wali_kelas_id: classWaliId || null,
      };
      if (editingClass) {
        await updateClass(editingClass.id, payload);
        setSuccessMessage(`Kelas ${payload.nama_kelas} berhasil diperbarui.`);
      } else {
        await createClass(payload);
        setSuccessMessage(`Kelas ${payload.nama_kelas} berhasil ditambahkan.`);
      }
      setClassDialogOpen(false);
      await loadAll();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : "Gagal menyimpan kelas."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClass = async (cls: ClassItem) => {
    if (!window.confirm(`Hapus kelas "${cls.nama_kelas}"?`)) return;
    setErrorMessage(null);
    try {
      await deleteClass(cls.id);
      setSuccessMessage(`Kelas ${cls.nama_kelas} berhasil dihapus.`);
      await loadAll();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : "Gagal menghapus kelas."
      );
    }
  };

  // --- Student handlers ---
  const openStudentDialog = (stu?: StudentItem) => {
    setEditingStudent(stu ?? null);
    setStuNisn(stu?.nisn ?? "");
    setStuNama(stu?.nama ?? "");
    setStuClassId(stu?.class_id ?? classes[0]?.id ?? "");
    setStuGender(stu?.jenis_kelamin ?? "L");
    setStuActive(stu?.status_aktif ?? true);
    setStudentDialogOpen(true);
  };

  const handleSaveStudent = async () => {
    setSaving(true);
    setErrorMessage(null);
    try {
      const payload = {
        nisn: stuNisn.trim(),
        nama: stuNama.trim(),
        class_id: stuClassId,
        jenis_kelamin: stuGender,
        status_aktif: stuActive,
      };
      if (editingStudent) {
        await updateStudent(editingStudent.id, payload);
        setSuccessMessage(`Data siswa ${payload.nama} berhasil diperbarui.`);
      } else {
        await createStudent(payload);
        setSuccessMessage(`Siswa ${payload.nama} berhasil ditambahkan.`);
      }
      setStudentDialogOpen(false);
      await loadAll();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : "Gagal menyimpan siswa."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStudent = async (stu: StudentItem) => {
    if (
      !window.confirm(
        `Hapus siswa "${stu.nama}" (${stu.nisn}) beserta data wajah & kehadirannya?`
      )
    ) {
      return;
    }
    setErrorMessage(null);
    try {
      await deleteStudent(stu.id);
      setSuccessMessage(`Siswa ${stu.nama} berhasil dihapus.`);
      await loadAll();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : "Gagal menghapus siswa."
      );
    }
  };

  // --- Guardian handlers ---
  const openGuardianDialog = (g?: GuardianItem) => {
    setEditingGuardian(g ?? null);
    setGuaStudentId(g?.student_id ?? students[0]?.id ?? "");
    setGuaNama(g?.nama ?? "");
    setGuaHubungan(g?.hubungan ?? "ayah");
    setGuaWhatsapp(g?.no_whatsapp ?? "");
    setGuaPrimary(g?.is_primary ?? true);
    setGuardianDialogOpen(true);
  };

  const handleSaveGuardian = async () => {
    setSaving(true);
    setErrorMessage(null);
    try {
      if (editingGuardian) {
        await updateGuardian(editingGuardian.id, {
          nama: guaNama.trim(),
          hubungan: guaHubungan,
          no_whatsapp: guaWhatsapp.trim(),
          is_primary: guaPrimary,
        });
        setSuccessMessage(`Data wali ${guaNama} berhasil diperbarui.`);
      } else {
        await createGuardian({
          student_id: guaStudentId,
          nama: guaNama.trim(),
          hubungan: guaHubungan,
          no_whatsapp: guaWhatsapp.trim(),
          is_primary: guaPrimary,
        });
        setSuccessMessage(`Wali murid ${guaNama} berhasil ditambahkan.`);
      }
      setGuardianDialogOpen(false);
      await loadAll();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : "Gagal menyimpan data wali."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGuardian = async (g: GuardianItem) => {
    if (!window.confirm(`Hapus wali murid "${g.nama}"?`)) return;
    setErrorMessage(null);
    try {
      await deleteGuardian(g.id);
      setSuccessMessage(`Data wali ${g.nama} berhasil dihapus.`);
      await loadAll();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : "Gagal menghapus data wali."
      );
    }
  };

  // --- Teacher handlers ---
  const openTeacherDialog = (t?: TeacherItem) => {
    setEditingTeacher(t ?? null);
    setTeaNama(t?.nama ?? "");
    setTeaEmail(t?.email ?? "");
    setTeaPassword("");
    setTeaHp(t?.no_hp ?? "");
    setTeaRole(t?.role ?? "guru_piket");
    setTeaActive(t?.is_active ?? true);
    setTeacherDialogOpen(true);
  };

  const handleSaveTeacher = async () => {
    setSaving(true);
    setErrorMessage(null);
    try {
      if (editingTeacher) {
        await updateTeacher(editingTeacher.id, {
          nama: teaNama.trim(),
          email: teaEmail.trim(),
          ...(teaPassword.trim() ? { password: teaPassword.trim() } : {}),
          no_hp: teaHp.trim() || null,
          role: teaRole,
          is_active: teaActive,
        });
        setSuccessMessage(`Akun ${teaNama} berhasil diperbarui.`);
      } else {
        await createTeacher({
          nama: teaNama.trim(),
          email: teaEmail.trim(),
          password: teaPassword,
          no_hp: teaHp.trim() || null,
          role: teaRole,
          is_active: teaActive,
        });
        setSuccessMessage(`Akun ${teaNama} berhasil ditambahkan.`);
      }
      setTeacherDialogOpen(false);
      await loadAll();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : "Gagal menyimpan akun guru."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTeacher = async (t: TeacherItem) => {
    if (!window.confirm(`Hapus akun "${t.nama}" (${t.email})?`)) return;
    setErrorMessage(null);
    try {
      await deleteTeacher(t.id);
      setSuccessMessage(`Akun ${t.nama} berhasil dihapus.`);
      await loadAll();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : "Gagal menghapus akun."
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            Master Data Sekolah
          </h2>
          <p className="text-sm text-muted-foreground">
            Kelola data Siswa, Kelas, Wali Murid (WhatsApp penerima notifikasi),
            serta akun Guru Piket &amp; Admin.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadAll()}>
          <RefreshCw className="h-4 w-4" />
          Muat Ulang
        </Button>
      </div>

      {successMessage && (
        <Alert variant="success" className="items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSuccessMessage(null)}
          >
            Tutup
          </Button>
        </Alert>
      )}

      {errorMessage && (
        <Alert variant="destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </Alert>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="students">
            <Users className="h-4 w-4" />
            Siswa ({students.length})
          </TabsTrigger>
          <TabsTrigger value="classes">
            <BookOpen className="h-4 w-4" />
            Kelas ({classes.length})
          </TabsTrigger>
          <TabsTrigger value="guardians">
            <UserSquare2 className="h-4 w-4" />
            Wali Murid ({guardians.length})
          </TabsTrigger>
          <TabsTrigger value="teachers">
            <Shield className="h-4 w-4" />
            Guru Piket &amp; Admin ({teachers.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB SISWA */}
        <TabsContent value="students">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Data Siswa</CardTitle>
                <CardDescription>
                  Siswa aktif dapat memindai wajah dan menggunakan jalur NISN.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  placeholder="Cari nama / NISN / kelas..."
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  className="w-56"
                />
                <Button
                  size="sm"
                  disabled={classes.length === 0}
                  onClick={() => openStudentDialog()}
                >
                  <Plus className="h-4 w-4" />
                  Tambah Siswa
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {classes.length === 0 && (
                <Alert className="mb-4">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Tambahkan minimal 1 kelas pada tab <strong>Kelas</strong>{" "}
                    terlebih dahulu sebelum menambah siswa.
                  </span>
                </Alert>
              )}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nama &amp; NISN</TableHead>
                    <TableHead>Kelas</TableHead>
                    <TableHead>L/P</TableHead>
                    <TableHead>Sampel Wajah</TableHead>
                    <TableHead>Wali</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="py-8 text-center text-muted-foreground"
                      >
                        Memuat data siswa...
                      </TableCell>
                    </TableRow>
                  ) : students.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="py-8 text-center text-muted-foreground"
                      >
                        Belum ada data siswa.
                      </TableCell>
                    </TableRow>
                  ) : (
                    students.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell>
                          <div className="font-medium">{s.nama}</div>
                          <div className="font-mono text-xs text-muted-foreground">
                            {s.nisn}
                          </div>
                        </TableCell>
                        <TableCell>{s.nama_kelas}</TableCell>
                        <TableCell>{s.jenis_kelamin}</TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              s.active_face_count > 0 ? "success" : "outline"
                            }
                          >
                            {s.active_face_count} foto
                          </Badge>
                        </TableCell>
                        <TableCell>{s.guardian_count} wali</TableCell>
                        <TableCell>
                          <Badge
                            variant={s.status_aktif ? "success" : "secondary"}
                          >
                            {s.status_aktif ? "Aktif" : "Non-Aktif"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right space-x-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => openStudentDialog(s)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => void handleDeleteStudent(s)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB KELAS */}
        <TabsContent value="classes">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Data Kelas</CardTitle>
                <CardDescription>Daftar rombongan belajar sekolah.</CardDescription>
              </div>
              <Button size="sm" onClick={() => openClassDialog()}>
                <Plus className="h-4 w-4" />
                Tambah Kelas
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nama Kelas</TableHead>
                    <TableHead>Tingkat</TableHead>
                    <TableHead>Wali Kelas</TableHead>
                    <TableHead>Jumlah Siswa</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {classes.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="py-8 text-center text-muted-foreground"
                      >
                        Belum ada data kelas.
                      </TableCell>
                    </TableRow>
                  ) : (
                    classes.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="font-medium">
                          {c.nama_kelas}
                        </TableCell>
                        <TableCell>{c.tingkat}</TableCell>
                        <TableCell>{c.wali_kelas_nama || "—"}</TableCell>
                        <TableCell>{c.student_count} siswa</TableCell>
                        <TableCell className="text-right space-x-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => openClassDialog(c)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => void handleDeleteClass(c)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB WALI MURID */}
        <TabsContent value="guardians">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Data Wali Murid</CardTitle>
                <CardDescription>
                  Wali bertanda <strong>Utama</strong> menerima notifikasi
                  WhatsApp keterlambatan &amp; kabar tidak hadir.
                </CardDescription>
              </div>
              <Button
                size="sm"
                disabled={students.length === 0}
                onClick={() => openGuardianDialog()}
              >
                <Plus className="h-4 w-4" />
                Tambah Wali
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Siswa</TableHead>
                    <TableHead>Nama Wali</TableHead>
                    <TableHead>Hubungan</TableHead>
                    <TableHead>No. WhatsApp</TableHead>
                    <TableHead>Penerima WA</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {guardians.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="py-8 text-center text-muted-foreground"
                      >
                        Belum ada data wali murid.
                      </TableCell>
                    </TableRow>
                  ) : (
                    guardians.map((g) => (
                      <TableRow key={g.id}>
                        <TableCell>
                          <div className="font-medium">{g.student_name}</div>
                          <div className="font-mono text-xs text-muted-foreground">
                            {g.student_nisn}
                          </div>
                        </TableCell>
                        <TableCell className="font-medium">{g.nama}</TableCell>
                        <TableCell className="capitalize">
                          {g.hubungan}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          +{g.no_whatsapp}
                        </TableCell>
                        <TableCell>
                          {g.is_primary ? (
                            <Badge variant="success">Wali Utama</Badge>
                          ) : (
                            <Badge variant="outline">Cadangan</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right space-x-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => openGuardianDialog(g)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => void handleDeleteGuardian(g)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB GURU PIKET & ADMIN */}
        <TabsContent value="teachers">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Akun Guru Piket &amp; Admin</CardTitle>
                <CardDescription>
                  Kelola hak akses login dashboard sekolah.
                </CardDescription>
              </div>
              <Button size="sm" onClick={() => openTeacherDialog()}>
                <Plus className="h-4 w-4" />
                Tambah Akun
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nama</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>No. HP</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {teachers.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-medium">{t.nama}</TableCell>
                      <TableCell className="text-xs">{t.email}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {t.no_hp || "—"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={t.role === "admin" ? "default" : "secondary"}
                        >
                          {t.role === "admin" ? "Admin" : "Guru Piket"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={t.is_active ? "success" : "secondary"}>
                          {t.is_active ? "Aktif" : "Non-Aktif"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => openTeacherDialog(t)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => void handleDeleteTeacher(t)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* DIALOG KELAS */}
      <Dialog open={classDialogOpen} onOpenChange={setClassDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingClass ? "Edit Kelas" : "Tambah Kelas"}
            </DialogTitle>
            <DialogDescription>
              Lengkapi nama rombel, tingkat, dan guru wali kelas opsional.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Nama Kelas</Label>
              <Input
                placeholder="Contoh: XII IPA 1"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Tingkat</Label>
              <select
                value={classTingkat}
                onChange={(e) => setClassTingkat(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="X">X</option>
                <option value="XI">XI</option>
                <option value="XII">XII</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Wali Kelas (Opsional)</Label>
              <select
                value={classWaliId}
                onChange={(e) => setClassWaliId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="">— Tanpa Wali Kelas —</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nama}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClassDialogOpen(false)}>
              Batal
            </Button>
            <Button disabled={saving} onClick={() => void handleSaveClass()}>
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG SISWA */}
      <Dialog open={studentDialogOpen} onOpenChange={setStudentDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingStudent ? "Edit Data Siswa" : "Tambah Siswa"}
            </DialogTitle>
            <DialogDescription>
              Masukkan NISN unik, nama lengkap, kelas, dan status aktif siswa.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>NISN</Label>
              <Input
                placeholder="Contoh: 0081234567"
                value={stuNisn}
                onChange={(e) => setStuNisn(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Nama Lengkap</Label>
              <Input
                placeholder="Nama lengkap siswa"
                value={stuNama}
                onChange={(e) => setStuNama(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Kelas</Label>
                <select
                  value={stuClassId}
                  onChange={(e) => setStuClassId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nama_kelas}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Jenis Kelamin</Label>
                <select
                  value={stuGender}
                  onChange={(e) => setStuGender(e.target.value as "L" | "P")}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="L">Laki-laki (L)</option>
                  <option value="P">Perempuan (P)</option>
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 pt-1 text-sm">
              <input
                type="checkbox"
                checked={stuActive}
                onChange={(e) => setStuActive(e.target.checked)}
                className="h-4 w-4 rounded border-input"
              />
              <span>Siswa masih aktif bersekolah</span>
            </label>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setStudentDialogOpen(false)}
            >
              Batal
            </Button>
            <Button disabled={saving} onClick={() => void handleSaveStudent()}>
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG WALI */}
      <Dialog open={guardianDialogOpen} onOpenChange={setGuardianDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingGuardian ? "Edit Wali Murid" : "Tambah Wali Murid"}
            </DialogTitle>
            <DialogDescription>
              Nomor WhatsApp akan dinormalisasi ke format internasional (`62...`).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {!editingGuardian && (
              <div className="space-y-1">
                <Label>Siswa</Label>
                <select
                  value={guaStudentId}
                  onChange={(e) => setGuaStudentId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nama} ({s.nisn} — {s.nama_kelas})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="space-y-1">
              <Label>Nama Wali</Label>
              <Input
                value={guaNama}
                onChange={(e) => setGuaNama(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Hubungan</Label>
                <select
                  value={guaHubungan}
                  onChange={(e) =>
                    setGuaHubungan(e.target.value as "ayah" | "ibu" | "wali")
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="ayah">Ayah</option>
                  <option value="ibu">Ibu</option>
                  <option value="wali">Wali</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>No. WhatsApp</Label>
                <Input
                  placeholder="0812xxxxxxxx"
                  value={guaWhatsapp}
                  onChange={(e) => setGuaWhatsapp(e.target.value)}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 pt-1 text-sm">
              <input
                type="checkbox"
                checked={guaPrimary}
                onChange={(e) => setGuaPrimary(e.target.checked)}
                className="h-4 w-4 rounded border-input"
              />
              <span>Jadikan Wali Utama penerima notifikasi WhatsApp</span>
            </label>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setGuardianDialogOpen(false)}
            >
              Batal
            </Button>
            <Button disabled={saving} onClick={() => void handleSaveGuardian()}>
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG GURU / ADMIN */}
      <Dialog open={teacherDialogOpen} onOpenChange={setTeacherDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingTeacher ? "Edit Akun Guru/Admin" : "Tambah Akun Guru/Admin"}
            </DialogTitle>
            <DialogDescription>
              {editingTeacher
                ? "Biarkan kata sandi kosong jika tidak ingin mengubahnya."
                : "Kata sandi minimal 6 karakter."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Nama Lengkap</Label>
              <Input
                value={teaNama}
                onChange={(e) => setTeaNama(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Email Login</Label>
              <Input
                type="email"
                value={teaEmail}
                onChange={(e) => setTeaEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>
                Kata Sandi {editingTeacher ? "(Opsional)" : "(Wajib)"}
              </Label>
              <Input
                type="password"
                value={teaPassword}
                onChange={(e) => setTeaPassword(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>No. HP (Opsional)</Label>
                <Input
                  value={teaHp}
                  onChange={(e) => setTeaHp(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Role</Label>
                <select
                  value={teaRole}
                  onChange={(e) => setTeaRole(e.target.value as UserRole)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="guru_piket">Guru Piket</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 pt-1 text-sm">
              <input
                type="checkbox"
                checked={teaActive}
                onChange={(e) => setTeaActive(e.target.checked)}
                className="h-4 w-4 rounded border-input"
              />
              <span>Akun aktif</span>
            </label>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setTeacherDialogOpen(false)}
            >
              Batal
            </Button>
            <Button disabled={saving} onClick={() => void handleSaveTeacher()}>
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
