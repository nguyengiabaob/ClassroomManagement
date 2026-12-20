import { type FormEvent } from "react"
import { Mail, Phone, UserRound } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { userInforamation } from "../features/dashboard/InstructorService"

interface ModalAddingStudentProps {
  dataUpdate?: userInforamation | unknown
  isModalOpen: boolean
  handleCancel: () => void
  onFinishAddStudent: (value: userInforamation) => void
}

export default function ModalAddingStudent({
  dataUpdate,
  isModalOpen,
  handleCancel,
  onFinishAddStudent,
}: ModalAddingStudentProps) {
  const student = (dataUpdate ?? {}) as Partial<userInforamation>
  const isEditing = Boolean(student.id)

  const submitStudent = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    onFinishAddStudent({
      id: String(data.get("id") ?? ""),
      fullName: String(data.get("fullName") ?? "").trim(),
      email: String(data.get("email") ?? "").trim(),
      phone: String(data.get("phone") ?? "").trim(),
    })
  }

  return (
    <Dialog open={isModalOpen} onOpenChange={(open) => !open && handleCancel()}>
      <DialogContent className="max-w-[540px]">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Student" : "Add New Student"}</DialogTitle>
          <DialogDescription>
            Enter the student&apos;s name and contact details for the roster.
          </DialogDescription>
        </DialogHeader>

        <form
          key={`${student.id ?? "new"}-${isModalOpen}`}
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={submitStudent}
        >
          <DialogBody className="grid gap-4">
            <input type="hidden" name="id" defaultValue={student.id} />

            <div className="grid gap-1.5">
              <Label htmlFor="student-name" className="text-[13px] font-medium text-[#131416]">
                Full name
              </Label>
              <div className="relative">
                <UserRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#5d5f60]" />
                <Input
                  id="student-name"
                  name="fullName"
                  defaultValue={student.fullName}
                  placeholder="Nguyen Minh Anh"
                  className="h-[38px] rounded-[6px] border-[#cdced1] bg-white pl-9 text-[14px] text-[#131416] placeholder:text-[#6b6b6b] focus-visible:border-[#b88d3e] focus-visible:ring-[#b88d3e]/20"
                  required
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="student-email" className="text-[13px] font-medium text-[#131416]">
                  Email address
                </Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#5d5f60]" />
                  <Input
                    id="student-email"
                    name="email"
                    type="email"
                    defaultValue={student.email}
                    placeholder="minhanh@constructfriendly.vn"
                    className="h-[38px] rounded-[6px] border-[#cdced1] bg-white pl-9 text-[14px] text-[#131416] placeholder:text-[#6b6b6b] focus-visible:border-[#b88d3e] focus-visible:ring-[#b88d3e]/20"
                    required
                  />
                </div>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="student-phone" className="text-[13px] font-medium text-[#131416]">
                  Phone number
                </Label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#5d5f60]" />
                  <Input
                    id="student-phone"
                    name="phone"
                    type="tel"
                    defaultValue={student.phone}
                    placeholder="0903 128 456"
                    className="h-[38px] rounded-[6px] border-[#cdced1] bg-white pl-9 text-[14px] tabular-nums text-[#131416] placeholder:text-[#6b6b6b] focus-visible:border-[#b88d3e] focus-visible:ring-[#b88d3e]/20"
                    required
                  />
                </div>
              </div>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={handleCancel}
              className="h-9 rounded-[6px] border-[#cdced1] bg-white px-4 text-[13.5px] font-medium text-[#131416] hover:bg-[#f4f6f8]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="h-9 rounded-[6px] bg-[var(--action)] px-4 text-[13.5px] font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)]"
            >
              {isEditing ? "Save changes" : "Add student"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
